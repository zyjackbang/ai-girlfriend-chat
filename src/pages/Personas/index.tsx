import { PersonasPage } from "./PersonasPage"
import { usePersonas } from "./usePersonas"

export default function PersonasRoute() {
  const vm = usePersonas()
  return <PersonasPage {...vm} />
}
