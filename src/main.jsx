import { createRoot } from "react-dom/client";
import "./movidata.css"; // hoja de estilos MOVIDATA (incluye MapLibre)
import "./styles.css"; // ajustes propios: tabla, gráficos y paneles
import App from "./App.jsx";

createRoot(document.getElementById("root")).render(<App />);
