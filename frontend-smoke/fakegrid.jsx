import React from "react";
// Stand-in for @mui/x-data-grid that honours the props the Store page uses.
export const DataGrid = ({ rows, columns, paginationModel, onPaginationModelChange, rowCount, pageSizeOptions, sortModel, onSortModelChange, loading }) => (
  <div role="grid" aria-busy={loading ? "true" : "false"} data-rowcount={rowCount}>
    <div role="row">{columns.map((c) => <span role="columnheader" key={c.field}>{c.headerName}</span>)}</div>
    {rows.map((row) => (
      <div role="row" data-id={row.id} key={row.id}>
        {columns.map((c) => <span role="gridcell" key={c.field}>{c.renderCell ? c.renderCell({ row, value: row[c.field], field: c.field }) : String(row[c.field] ?? "")}</span>)}
      </div>))}
    <button aria-label="Go to next page" onClick={() => onPaginationModelChange({ page: paginationModel.page + 1, pageSize: paginationModel.pageSize })}>next</button>
    <select aria-label="Rows per page" value={paginationModel.pageSize} onChange={(e) => onPaginationModelChange({ page: 0, pageSize: Number(e.target.value) })}>{pageSizeOptions.map((n) => <option key={n}>{n}</option>)}</select>
    <button aria-label="Sort by stock code" onClick={() => onSortModelChange([{ field: "stockCode", sort: "asc" }])}>sort</button>
  </div>
);
