import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'
import './pie.css'
import PieApp from './PieApp.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <PieApp />
  </StrictMode>,
)
