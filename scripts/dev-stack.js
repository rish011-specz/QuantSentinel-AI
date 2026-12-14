import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import mlServiceConfig from '../server/config/mlService.cjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const serverEnvPath = path.join(root, 'server', '.env');
const serverEnv = fs.existsSync(serverEnvPath)
    ? dotenv.parse(fs.readFileSync(serverEnvPath, 'utf8'))
    : {};
const { DEFAULT_ML_SERVICE_URL } = mlServiceConfig;
const configuredMlUrl = serverEnv.ML_SERVICE_URL || process.env.ML_SERVICE_URL || DEFAULT_ML_SERVICE_URL;
let mlUrl;
try {
    mlUrl = new URL(configuredMlUrl);
} catch {
    throw new Error('Configured ML_SERVICE_URL is invalid.');
}
if (!['http:', 'https:'].includes(mlUrl.protocol) || mlUrl.username || mlUrl.password || mlUrl.search || mlUrl.hash) {
    throw new Error('ML_SERVICE_URL must be an HTTP or HTTPS base URL without credentials, query, or fragment.');
}
const serverPort = Number(serverEnv.PORT || process.env.PORT || 3001);
const vitePort = 5173;
const pythonExecutable = 'C:\\venvs\\qs-ml\\Scripts\\python.exe';
const mlServiceDir = path.join(root, 'ml-service');
const viteEntry = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');
const lockOwner = String(process.env.USERNAME || 'user').replace(/[^a-z0-9._-]/gi, '_');
const mlStartupLockPath = path.join(os.tmpdir(), `quantsentinel-ml-${lockOwner}-8000.lock`);
const mlOnly = process.argv.includes('--ml-only');
const ownedChildren = [];
let shuttingDown = false;
let resolveStackShutdown;

function log(message) {
    console.log(`[dev] ${message}`);
}

function isHealthy(url, validate, timeoutMs = 1800) {
    return fetch(url, { signal: AbortSignal.timeout(timeoutMs) })
        .then(async (response) => {
            const contentType = response.headers.get('content-type') || '';
            const body = contentType.includes('application/json')
                ? await response.json().catch(() => null)
                : await response.text();
            return response.ok && validate(body);
        })
        .catch(() => false);
}

function isPortListening(port) {
    return new Promise((resolve) => {
        const socket = net.createConnection({ host: '127.0.0.1', port });
        socket.once('connect', () => {
            socket.destroy();
            resolve(true);
        });
        socket.once('error', () => resolve(false));
    });
}

function isProcessRunning(pid) {
    try {
        process.kill(pid, 0);
        return true;
    } catch (error) {
        return error.code === 'EPERM';
    }
}

async function acquireMlStartupLock(healthUrl) {
    const deadline = Date.now() + 90000;
    while (Date.now() < deadline) {
        try {
            const descriptor = fs.openSync(mlStartupLockPath, 'wx');
            fs.writeFileSync(descriptor, String(process.pid));
            return () => {
                fs.closeSync(descriptor);
                try {
                    if (Number(fs.readFileSync(mlStartupLockPath, 'utf8')) === process.pid) {
                        fs.unlinkSync(mlStartupLockPath);
                    }
                } catch (error) {
                    if (error.code !== 'ENOENT') throw error;
                }
            };
        } catch (error) {
            if (error.code !== 'EEXIST') throw error;
            if (await isHealthy(healthUrl, (body) => body?.status === 'ok')) return null;

            let lockContents;
            let lockAgeMs;
            try {
                lockContents = fs.readFileSync(mlStartupLockPath, 'utf8').trim();
                lockAgeMs = Date.now() - fs.statSync(mlStartupLockPath).mtimeMs;
            } catch (readError) {
                if (readError.code === 'ENOENT') continue;
                throw readError;
            }
            const ownerPid = Number(lockContents);
            if ((ownerPid && !isProcessRunning(ownerPid)) || (!ownerPid && lockAgeMs > 5000)) {
                fs.unlinkSync(mlStartupLockPath);
                continue;
            }
            await new Promise((resolve) => setTimeout(resolve, 500));
        }
    }
    throw new Error('Another development launcher is still starting the ML service, but it did not become healthy.');
}

function launch(name, command, args, cwd) {
    const child = spawn(command, args, {
        cwd,
        env: process.env,
        stdio: 'inherit',
        windowsHide: true,
    });
    child.serviceName = name;
    child.spawnError = null;
    child.on('error', (error) => {
        child.spawnError = error;
    });
    child.once('exit', (code, signal) => {
        if (!shuttingDown) {
            if (name === 'FastAPI ML service' && !mlOnly) {
                console.error(`[dev] FastAPI ML service exited unexpectedly (code ${code ?? 'unknown'}, signal ${signal ?? 'none'}). News Sentiment will report the outage; run "npm run ml:start" to restart it.`);
                return;
            }
            console.error(`[dev] ${name} exited unexpectedly (code ${code ?? 'unknown'}, signal ${signal ?? 'none'}).`);
            requestShutdown(1);
        }
    });
    ownedChildren.push(child);
    return child;
}

function requestShutdown(exitCode = 0) {
    if (shuttingDown) return;
    shuttingDown = true;
    process.exitCode = exitCode;
    for (const child of ownedChildren) {
        if (child.exitCode === null && !child.killed) child.kill();
    }
    resolveStackShutdown?.();
}

async function ensureService({
    name,
    healthUrl,
    isHealthyResponse,
    localPort,
    command,
    args,
    cwd,
    timeoutMs = 45000,
}) {
    if (await isHealthy(healthUrl, isHealthyResponse)) {
        log(`Reusing healthy ${name}.`);
        return false;
    }

    if (await isPortListening(localPort)) {
        throw new Error(`${name} port ${localPort} is occupied, but its health check failed. Inspect the listener; it was not terminated.`);
    }

    const child = launch(name, command, args, cwd);
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        if (child.spawnError) throw new Error(`Could not start ${name}: ${child.spawnError.message}`);
        if (child.exitCode !== null) throw new Error(`${name} exited before passing its health check (code ${child.exitCode}).`);
        if (await isHealthy(healthUrl, isHealthyResponse)) {
            log(`Started ${name}.`);
            return true;
        }
        await new Promise((resolve) => setTimeout(resolve, 500));
    }

    throw new Error(`${name} did not pass its health check within ${Math.round(timeoutMs / 1000)} seconds. Review the service output above.`);
}

async function startMlService() {
    const healthUrl = `${configuredMlUrl.replace(/\/+$/, '')}/health`;
    const canStartLocally = ['localhost', '127.0.0.1', '::1'].includes(mlUrl.hostname)
        && Number(mlUrl.port || (mlUrl.protocol === 'https:' ? 443 : 80)) === 8000
        && ['', '/'].includes(mlUrl.pathname)
        && mlUrl.protocol === 'http:';

    if (!canStartLocally) {
        if (await isHealthy(healthUrl, (body) => body?.status === 'ok')) {
            log('Reusing the configured healthy ML service.');
            return false;
        }
        throw new Error('Configured ML_SERVICE_URL is unreachable. Automatic development startup only launches the local service on port 8000.');
    }

    if (await isHealthy(healthUrl, (body) => body?.status === 'ok')) {
        log('Reusing healthy FastAPI ML service.');
        return false;
    }

    if (!fs.existsSync(pythonExecutable)) {
        throw new Error(`The required Python interpreter was not found at ${pythonExecutable}.`);
    }
    if (!fs.existsSync(path.join(mlServiceDir, 'main.py'))) {
        throw new Error('The existing FastAPI application was not found at ml-service/main.py.');
    }

    const releaseLock = await acquireMlStartupLock(healthUrl);
    if (!releaseLock) {
        log('Reusing the ML service started by another development launcher.');
        return false;
    }
    try {
        return await ensureService({
            name: 'FastAPI ML service',
            healthUrl,
            isHealthyResponse: (body) => body?.status === 'ok',
            localPort: 8000,
            command: pythonExecutable,
            args: ['-m', 'uvicorn', 'main:app', '--host', '127.0.0.1', '--port', '8000'],
            cwd: mlServiceDir,
            timeoutMs: 90000,
        });
    } finally {
        releaseLock();
    }
}

async function startBackend() {
    return ensureService({
        name: 'Node backend',
        healthUrl: `http://127.0.0.1:${serverPort}/api/ml/health`,
        isHealthyResponse: (body) => body?.status === 'ok' && body?.state === 'connected',
        localPort: serverPort,
        command: process.execPath,
        args: ['--watch', 'server/index.js'],
        cwd: root,
        timeoutMs: 60000,
    });
}

async function startFrontend() {
    return ensureService({
        name: 'Vite frontend',
        healthUrl: `http://127.0.0.1:${vitePort}`,
        isHealthyResponse: (body) => typeof body === 'string' && body.includes('/@vite/client'),
        localPort: vitePort,
        command: process.execPath,
        args: [viteEntry, '--host', '127.0.0.1', '--port', String(vitePort), '--strictPort'],
        cwd: root,
        timeoutMs: 30000,
    });
}

async function main() {
    if (mlOnly) {
        const started = await startMlService();
        if (!started) {
            log('ML service is already healthy; no duplicate process was started.');
            return;
        }
        if (shuttingDown) return;
        log('ML service is ready. Press Ctrl+C to stop only the service started by this command.');
        await new Promise((resolve) => {
            resolveStackShutdown = resolve;
        });
        return;
    }

    let startedAny = false;
    startedAny = await startMlService() || startedAny;
    startedAny = await startBackend() || startedAny;
    startedAny = await startFrontend() || startedAny;

    if (!startedAny) {
        log('All services are already healthy; no duplicate processes were started.');
        return;
    }

    if (shuttingDown) return;
    log('Development stack is ready. Press Ctrl+C to stop only services started by this launcher.');
    await new Promise((resolve) => {
        resolveStackShutdown = resolve;
    });
}

process.on('SIGINT', () => requestShutdown(0));
process.on('SIGTERM', () => requestShutdown(0));

main().catch((error) => {
    console.error(`[dev] Startup failed: ${error.message}`);
    requestShutdown(1);
});
