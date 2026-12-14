import { Box, IconButton, Typography } from "@mui/material";
import { Button, TextField, useStoreUi } from "./store.ui";
import DeleteOutlineOutlinedIcon from "@mui/icons-material/DeleteOutlineOutlined";

// FSR-STO-035 / 036: up to 25 consumable lines saved together with a part.
export const MAX_LINES = 25;
export const emptyLine = () => ({ stockCode: "", description: "", quantity: "" });

const ConsumableLines = ({ lines, onChange, machineLabel }) => {
  const { panelSx, a11y } = useStoreUi();
  const set = (i, patch) => onChange(lines.map((l, n) => (n === i ? { ...l, ...patch } : l)));
  return (
    <Box sx={{ ...panelSx, gridColumn: "1 / -1", p: 2 }}>
      <Box display="flex" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={1}>
        <Typography fontWeight={600}>Consumables for this part ({lines.length}/{MAX_LINES})</Typography>
        <Button size="small" disabled={lines.length >= MAX_LINES} onClick={() => onChange([...lines, emptyLine()])}>+ Add consumable line</Button>
      </Box>
      <Typography variant="caption" color={a11y.muted}>Each line becomes its own consumable with its own serial, for {machineLabel || "the part's machine type"}. All lines are saved together with the part, or none are.</Typography>
      {lines.map((l, i) => (
        <Box key={i} display="grid" gridTemplateColumns={{ xs: "minmax(0,1fr)", sm: "1fr 1.5fr 0.7fr auto" }} gap={1} mt={1} alignItems="center">
          <TextField size="small" label={`Line ${i + 1} stock code *`} value={l.stockCode} onChange={(e) => set(i, { stockCode: e.target.value })} />
          <TextField size="small" label="Description *" value={l.description} onChange={(e) => set(i, { description: e.target.value })} />
          <TextField size="small" label="Quantity *" type="number" value={l.quantity} onChange={(e) => set(i, { quantity: e.target.value })} inputProps={{ min: 0, step: 1 }} />
          <IconButton aria-label={`Remove line ${i + 1}`} onClick={() => onChange(lines.filter((_, n) => n !== i))}><DeleteOutlineOutlinedIcon fontSize="small" /></IconButton>
        </Box>
      ))}
    </Box>
  );
};
export default ConsumableLines;
