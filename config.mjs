const production=['pairanoia.app','www.pairanoia.app','dangul960.github.io','pairanoia.dguller24.workers.dev'].includes(location.hostname)
export const homeURL=production?'https://pairanoia.app/':location.origin+location.pathname
export default '/api'
