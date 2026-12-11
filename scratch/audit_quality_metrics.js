const fs = require('fs');
const path = require('path');

let totalLines = 0;
let complexFunctions = 0;
let missingDocstrings = 0;
const complexFuncList = [];

function analyzeFile(filePath) {
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    const lines = content.split('\n');
    totalLines += lines.length;

    // Detect functions / methods
    // Rough complexity estimate based on branches: if, else, for, while, switch, case, &&, ||, catch
    let currentFunc = null;
    let braceDepth = 0;
    let branchCount = 0;
    let hasDocstring = false;

    lines.forEach((line, idx) => {
      const trimmed = line.trim();

      if (trimmed.startsWith('/**') || trimmed.startsWith('/*')) {
        hasDocstring = true;
      }

      // Method or function definition
      const funcMatch = line.match(/(?:async\s+)?(?:public\s+|private\s+|protected\s+)?(?:static\s+)?(\w+)\s*\([^)]*\)\s*(?::\s*[^{]+)?\s*\{/);
      if (funcMatch && !['if', 'for', 'while', 'switch', 'catch'].includes(funcMatch[1])) {
        if (!hasDocstring) {
          missingDocstrings++;
        }
        hasDocstring = false;
        
        currentFunc = {
          name: funcMatch[1],
          file: filePath.replace(/\\/g, '/'),
          line: idx + 1,
          startDepth: braceDepth,
          branches: 0
        };
      }

      // Count branch keywords
      const branches = (line.match(/\b(if|else\s+if|for|while|switch|case|catch)\b|&&|\|\||\?/g) || []).length;
      if (currentFunc) {
        currentFunc.branches += branches;
      }

      // Track braces
      const openBraces = (line.match(/\{/g) || []).length;
      const closeBraces = (line.match(/\}/g) || []).length;
      braceDepth += (openBraces - closeBraces);

      if (currentFunc && braceDepth <= currentFunc.startDepth) {
        if (currentFunc.branches >= 12) {
          complexFunctions++;
          complexFuncList.push({
            name: currentFunc.name,
            file: currentFunc.file,
            line: currentFunc.line,
            complexity: currentFunc.branches + 1
          });
        }
        currentFunc = null;
      }

      if (!trimmed.startsWith('*') && !trimmed.startsWith('//') && !trimmed.startsWith('/*')) {
        hasDocstring = false;
      }
    });
  } catch (e) {}
}

function walk(dir) {
  const entries = fs.readdirSync(dir);
  for (const entry of entries) {
    if (['node_modules', '.git', 'dist'].includes(entry)) continue;
    const full = path.join(dir, entry);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      walk(full);
    } else if (entry.endsWith('.ts') || entry.endsWith('.tsx') || entry.endsWith('.js') || entry.endsWith('.cjs')) {
      analyzeFile(full);
    }
  }
}

walk('.');

console.log(`=== CODE QUALITY METRICS ===`);
console.log(`Total lines analyzed: ${totalLines}`);
console.log(`Functions with high complexity: ${complexFunctions} (Scanner reported ~218)`);
console.log(`Missing docstrings estimated: ${missingDocstrings} (Scanner reported ~323)`);

complexFuncList.sort((a, b) => b.complexity - a.complexity);
console.log('\nTop 15 Most Complex Functions:');
complexFuncList.slice(0, 15).forEach((f, i) => {
  console.log(`${i+1}. [Complexity: ${f.complexity}] ${f.name} in ${f.file}:${f.line}`);
});