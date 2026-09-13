import http from 'http';

export function sendToBlender(pythonCode, host = process.env.BLENDER_HOST || '127.0.0.1') {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify({ code: pythonCode });
    const req = http.request({
      hostname: host,
      port: 9876,
      path: '/',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData)
      },
      timeout: 120000
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          resolve({ success: false, raw: data });
        }
      });
    });

    req.on('error', (err) => {
      reject(new Error(`Could not connect to Blender (port 9876). Is Blender running with blender_live_bridge.py? Details: ${err.message}`));
    });

    req.write(postData);
    req.end();
  });
}

// CLI usage: node tools/blender_client.js "bpy.ops.mesh.primitive_cube_add()"
if (process.argv[2]) {
  const code = process.argv.slice(2).join(' ');
  console.log('Sending to Blender:', code);
  sendToBlender(code)
    .then(res => console.log('Blender Response:', JSON.stringify(res, null, 2)))
    .catch(err => console.error('Error:', err.message));
}
