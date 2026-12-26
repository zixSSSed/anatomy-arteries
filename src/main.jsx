import { createRoot } from 'react-dom/client'
import '@fontsource-variable/golos-text/index.css'
import '@fontsource/pt-serif/cyrillic-400-italic.css'
import '@fontsource/pt-serif/latin-400-italic.css'
import './styles/app.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(<App />)

// после первого открытия атлас работает без интернета
if (import.meta.env.PROD && 'serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}))
