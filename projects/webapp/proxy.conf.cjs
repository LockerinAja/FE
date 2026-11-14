const backendUrl = 'https://chillpod-api-dadzgsbxgmewc4g9.malaysiawest-01.azurewebsites.net';

module.exports = {
  '/api': {
    target: backendUrl,
    changeOrigin: true,
    secure: true,
    configure(proxy) {
      // Local development goes through this same-origin proxy, so the API does not
      // need to accept localhost as a browser origin. Authentication still uses
      // the user's Supabase bearer token.
      proxy.on('proxyReq', (proxyRequest) => proxyRequest.removeHeader('origin'));
    },
  },
};
