import { addMessages } from "../../i18n";

// The board's words, for the view and the editor.
addMessages({
  en: {
    "nonogram.board": "Pixel board",
    "nonogram.cell": "Row {row}, column {col}",
    "nonogram.filled": "filled",
    "nonogram.crossed": "marked empty",
    "nonogram.empty": "empty",
    "nonogram.clues": "row numbers {row}, column numbers {col}",
  },
  vi: {
    "nonogram.board": "Bàn Pixel",
    "nonogram.cell": "Hàng {row}, cột {col}",
    "nonogram.filled": "đã tô",
    "nonogram.crossed": "đánh dấu trống",
    "nonogram.empty": "trống",
    "nonogram.clues": "số của hàng {row}, số của cột {col}",
  },
});
