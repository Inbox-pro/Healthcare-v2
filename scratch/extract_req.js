const fs = require('fs');
const readline = require('readline');

const rl = readline.createInterface({
  input: fs.createReadStream('C:\\Users\\MEET PATEL\\.gemini\\antigravity\\brain\\d60d84b4-d642-4a4e-bcc1-85588e30fade\\.system_generated\\logs\\transcript_full.jsonl'),
  crlfDelay: Infinity
});

rl.on('line', (line) => {
  if (line.includes('"step_index":4010') || line.includes('"step_index": 4010')) {
    const data = JSON.parse(line);
    console.log('Found step 4010 in full transcript, length:', data.content.length);
    fs.writeFileSync('scratch/master_mission_req_full.txt', data.content);
    console.log('Saved to scratch/master_mission_req_full.txt');
    process.exit(0);
  }
});

