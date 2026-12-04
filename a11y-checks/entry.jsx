import React from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import { MemoryRouter } from "react-router-dom";
import Page from "../src/scenes/schedule/schedule.jsx";
export const mount = (mode, container) => { const root = createRoot(container); flushSync(() => root.render(<MemoryRouter><ThemeProvider theme={createTheme({ palette: { mode } })}><Page /></ThemeProvider></MemoryRouter>)); return root; };
