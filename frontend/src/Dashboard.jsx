import './index.css'
import App from './App.jsx'
import { FilterProvider } from './context/FilterContext'

export default function Dashboard() {
  return (
    <FilterProvider>
      <App />
    </FilterProvider>
  )
}
