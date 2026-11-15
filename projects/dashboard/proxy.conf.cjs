const backendUrl = 'https://chillpod-api-dadzgsbxgmewc4g9.malaysiawest-01.azurewebsites.net';

module.exports = {
  '/api': {
    target: backendUrl,
    changeOrigin: true,
    secure: true,
    configure(proxy) {
      proxy.on('proxyReq', (proxyRequest) => proxyRequest.removeHeader('origin'));
    },
  },
};
