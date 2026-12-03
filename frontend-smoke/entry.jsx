import React from "react";
import { createRoot } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { ThemeProvider, createTheme, CssBaseline } from "@mui/material";
import { MemoryRouter } from "react-router-dom";
import { themeSettings } from "./src/theme";
import Schedule from "./src/scenes/schedule/schedule";
import SuperAdmin from "./src/scenes/superAdmin/superAdmin";
window.__mount = async (which) => {
  const el = document.getElementById("root");
  const root = createRoot(el);
  const Page = which === "schedule" ? Schedule : SuperAdmin;
  await act(async () => { root.render(<ThemeProvider theme={createTheme(themeSettings("dark"))}><CssBaseline /><MemoryRouter><Page /></MemoryRouter></ThemeProvider>); });
  return root;
};
window.__act = act;
