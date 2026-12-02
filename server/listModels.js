import dotenv from 'dotenv';
import Groq from 'groq-sdk';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env'), override: true });

try {
    const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
    const list = await groq.models.list();
    console.log(list.data.map((m) => m.id).join('\n'));
} catch (error) {
    console.error('Could not list models:', error?.message || error);
}