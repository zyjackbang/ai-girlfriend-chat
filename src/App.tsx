import { useEffect } from "react"
import { Route, Routes } from "react-router-dom"
import HomeRoute from "./pages/Home/index.tsx"
import PersonasRoute from "./pages/Personas/index.tsx"
import { bindMobileKeyboardInset } from "./lib/mobileViewport"

function App() {
  // 手机软键盘适配：输入框贴键盘上沿，不被顶到屏幕高处
  useEffect(() => bindMobileKeyboardInset(), [])

  return (
    <Routes>
      <Route path="/" element={<HomeRoute />} />
      <Route path="/personas" element={<PersonasRoute />} />
      <Route path="*" element={<HomeRoute />} />
    </Routes>
  )
}

export default App
