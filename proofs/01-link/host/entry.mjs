import { start } from './main.ts'
const { port } = await start(process.env.ROOKERY_SECRET)
console.log(`http://127.0.0.1:${port}/?secret=${process.env.ROOKERY_SECRET}`)
