import http from 'node:http';

const req = http.request({
  hostname: 'localhost',
  port: 3001,
  path: '/api/campaigns',
  method: 'GET'
}, (res) => {
  let data = '';
  res.on('data', (chunk) => data += chunk);
  res.on('end', () => {
    const j = JSON.parse(data);
    console.log('Campaigns applicationEndDate:');
    j.data.forEach(c => {
      console.log(`  ${c.id}: ${c.applicationEndDate}`);
    });
  });
});

req.on('error', (e) => console.error('Error:', e.message));
req.end();