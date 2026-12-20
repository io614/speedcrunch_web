import { calculate } from './engine.js'

self.onmessage = ({ data: { raw, settings, definitions } }) => {
  try {
    self.postMessage(calculate(raw, settings, definitions))
  } catch (error) {
    self.postMessage({ error: error.message.split('\n')[0].slice(0, 150) })
  }
}
