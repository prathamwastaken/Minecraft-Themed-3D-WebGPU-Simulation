const http = require('http');

const code = `
import bpy
cursor = bpy.context.scene.cursor.location
__result__ = f"{cursor.x:.4f}, {cursor.y:.4f}, {cursor.z:.4f}"
`;

const data = JSON.stringify({ code });

const options = {
  hostname: '127.0.0.1',
  port: 9876,
  path: '/',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': data.length
  }
};

const req = http.request(options, res => {
  let body = '';
  res.on('data', d => body += d);
  res.on('end', () => console.log('Response:', body));
});

req.on('error', error => console.error(error));
req.write(data);
req.end();
