const { BrowserSession } = require('./browser_harness');

async function test() {
  const b = new BrowserSession(9227);
  await b.launch();
  await b.navigate('http://localhost:3000/login', 2500);

  console.log('Typing bad email and password...');
  await b.type('input[type="email"]', 'nonexistent.user@inboxhealth.org');
  await b.type('input[type="password"]', 'WrongPassword999!');

  console.log('Clicking submit...');
  await b.click('#btn-login-submit');

  await new Promise(r => setTimeout(r, 3000));
  const errBox = await b.evaluate('document.querySelector(".bg-rose-50, [class*=\\"rose\\"]")?.outerHTML');
  console.log('Error box outerHTML:', errBox);

  const errors = await b.evaluate(`
    Array.from(document.querySelectorAll('p, div, span'))
      .filter(el => el.innerText && el.innerText.toLowerCase().includes('fail') || el.innerText && el.innerText.toLowerCase().includes('invalid'))
      .map(el => el.innerText)
  `);
  console.log('Found matching error texts:', errors);

  await b.close();
}

test();

