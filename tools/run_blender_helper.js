import http from 'http';

export function runBlenderPy(code, host = '127.0.0.1', port = 9876, timeoutMs = 600000) {
    return new Promise((resolve, reject) => {
        const postData = JSON.stringify({ code });
        const req = http.request({
            hostname: host,
            port: port,
            path: '/run',
            method: 'POST',
            timeout: timeoutMs,
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(postData)
            }
        }, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                try {
                    resolve(JSON.parse(data));
                } catch (e) {
                    resolve(data);
                }
            });
        });

        req.on('timeout', () => {
            req.destroy();
            reject(new Error(`Blender request timed out after ${timeoutMs / 1000}s`));
        });

        req.on('error', reject);
        req.write(postData);
        req.end();
    });
}
