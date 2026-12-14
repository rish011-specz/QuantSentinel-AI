import React from 'react';

const LIST_ITEM = /^\s*((?:[-*+])|(?:\d+[.)]))\s+(.+)$/;

function renderInline(text, keyPrefix) {
  const tokens = text.split(/(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`)/g);

  return tokens.map((token, index) => {
    const key = `${keyPrefix}-${index}`;
    if ((token.startsWith('**') && token.endsWith('**')) || (token.startsWith('__') && token.endsWith('__'))) {
      return <strong key={key}>{token.slice(2, -2)}</strong>;
    }
    if (token.startsWith('`') && token.endsWith('`')) {
      return <code key={key}>{token.slice(1, -1)}</code>;
    }
    return token;
  });
}

function splitTableRow(line) {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
}

function isTableDivider(line) {
  const cells = splitTableRow(line);
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

function isListLine(line) {
  return LIST_ITEM.test(line);
}

function renderTable(lines, key) {
  const headers = splitTableRow(lines[0]);
  const rows = lines.slice(1).map(splitTableRow);

  return (
    <div className="qs-quanty-markdown-table" key={key}>
      <table>
        <thead>
          <tr>{headers.map((cell, index) => <th key={`${key}-head-${index}`}>{renderInline(cell, `${key}-head-${index}`)}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={`${key}-row-${rowIndex}`}>
              {headers.map((_, cellIndex) => (
                <td key={`${key}-cell-${rowIndex}-${cellIndex}`}>
                  {renderInline(row[cellIndex] ?? '', `${key}-cell-${rowIndex}-${cellIndex}`)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function QuantyMarkdown({ children }) {
  const lines = String(children ?? '').replace(/\r\n?/g, '\n').split('\n');
  const blocks = [];
  let index = 0;

  while (index < lines.length) {
    if (!lines[index].trim()) {
      index += 1;
      continue;
    }

    if (lines[index].includes('|') && index + 1 < lines.length && isTableDivider(lines[index + 1])) {
      const tableLines = [lines[index]];
      index += 2;
      while (index < lines.length && lines[index].includes('|') && lines[index].trim()) {
        tableLines.push(lines[index]);
        index += 1;
      }
      blocks.push(renderTable(tableLines, `table-${blocks.length}`));
      continue;
    }

    const firstItem = LIST_ITEM.exec(lines[index]);
    if (firstItem) {
      const ordered = /^\d/.test(firstItem[1]);
      const items = [];
      while (index < lines.length) {
        const item = LIST_ITEM.exec(lines[index]);
        if (!item || ordered !== /^\d/.test(item[1])) break;
        items.push(item[2]);
        index += 1;
      }
      const List = ordered ? 'ol' : 'ul';
      blocks.push(
        <List key={`list-${blocks.length}`}>
          {items.map((item, itemIndex) => (
            <li key={`list-${blocks.length}-${itemIndex}`}>{renderInline(item, `list-${blocks.length}-${itemIndex}`)}</li>
          ))}
        </List>,
      );
      continue;
    }

    const paragraph = [];
    while (index < lines.length && lines[index].trim() && !isListLine(lines[index])) {
      const isTable = lines[index].includes('|')
        && index + 1 < lines.length
        && isTableDivider(lines[index + 1]);
      if (isTable) break;
      paragraph.push(lines[index]);
      index += 1;
    }

    if (paragraph.length) {
      blocks.push(
        <p key={`paragraph-${blocks.length}`}>
          {paragraph.map((line, lineIndex) => (
            <React.Fragment key={`paragraph-${blocks.length}-${lineIndex}`}>
              {lineIndex > 0 ? <br /> : null}
              {renderInline(line, `paragraph-${blocks.length}-${lineIndex}`)}
            </React.Fragment>
          ))}
        </p>,
      );
    } else {
      index += 1;
    }
  }

  return <div className="qs-quanty-markdown">{blocks}</div>;
}
