function getInitials(name) {
  if (!name || typeof name !== 'string') return '';
  const trimmed = name.trim();
  if (!trimmed) return '';

  const PREFIXES = new Set(['dr', 'dr.', 'doctor', 'prof', 'prof.', 'professor', 'mr', 'mr.', 'mrs', 'mrs.', 'ms', 'ms.', 'miss']);
  const rawTokens = trimmed.split(/\s+/).filter(Boolean);
  if (rawTokens.length === 0) return '';

  // Filter out leading title / prefix tokens
  let tokens = rawTokens.filter((token) => !PREFIXES.has(token.toLowerCase()));
  if (tokens.length === 0) {
    tokens = rawTokens;
  }

  // Filter to tokens containing alphabetic characters if possible
  const alphaTokens = tokens.filter((token) => /[a-zA-Z]/.test(token));
  const finalTokens = alphaTokens.length > 0 ? alphaTokens : tokens;

  if (finalTokens.length === 1) {
    const firstChar = finalTokens[0].match(/[a-zA-Z0-9]/)?.[0] || finalTokens[0][0];
    return firstChar.toUpperCase();
  }

  const firstToken = finalTokens[0];
  const lastToken = finalTokens[finalTokens.length - 1];
  const firstChar = firstToken.match(/[a-zA-Z0-9]/)?.[0] || firstToken[0];
  const lastChar = lastToken.match(/[a-zA-Z0-9]/)?.[0] || lastToken[0];

  return (firstChar + lastChar).toUpperCase();
}

const tests = [
  ['Dr. Sarah Connor', 'SC'],
  ['Meet Patel', 'MP'],
  ['John', 'J'],
  ['Mary Jane Watson', 'MW'],
  ['Dr. John', 'J'],
  ['Prof. Charles Xavier', 'CX'],
  ['Dr. Beta Strange 0462', 'BS'],
  [null, ''],
  ['', ''],
  ['   ', ''],
  ['Dr.', 'D'],
  ['Mary-Jane Watson', 'MW']
];

let allPassed = true;
for (const [input, expected] of tests) {
  const result = getInitials(input);
  const pass = result === expected;
  if (!pass) allPassed = false;
  console.log((pass ? 'PASS' : 'FAIL') + ': "' + input + '" => "' + result + '" (expected "' + expected + '")');
}

if (!allPassed) {
  process.exit(1);
} else {
  console.log('\nAll initial tests PASSED successfully!');
}

