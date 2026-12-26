// Fill in the deployed Worker origin for GitHub Pages. Worker-hosted copies use the same origin.
const worker=''
export default location.hostname.endsWith('.github.io')?(worker?worker+'/api':null):'/api'
