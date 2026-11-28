const fs = require('fs');

const roomHtml = fs.readFileSync('room.html', 'utf8');

// Check for duplicate IDs in room.html
const idRegex = /id=["']([^"']+)["']/g;
let match;
const ids = new Map();
const duplicates = [];

while ((match = idRegex.exec(roomHtml)) !== null) {
  const id = match[1];
  if (ids.has(id)) {
    duplicates.push(id);
  } else {
    ids.set(id, true);
  }
}

console.log('Duplicate IDs found in room.html:', duplicates);

// Check if all document.getElementById calls in room.js exist in room.html
const roomJs = fs.readFileSync('js/room.js', 'utf8');
const getElRegex = /document\.getElementById\(["']([^"']+)["']\)/g;
const missingIds = [];

while ((match = getElRegex.exec(roomJs)) !== null) {
  const id = match[1];
  if (!ids.has(id)) {
    missingIds.push(id);
  }
}

console.log('IDs in room.js missing from room.html:', missingIds);
