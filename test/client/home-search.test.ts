import { expect, it } from "vitest";
import { searchNames } from "../../src/client/home/search.ts";

const NAMES = [
  "Tháp số",
  "Đếm khối",
  "Tháp Hà Nội",
  "Khối",
  "Đổi chỗ",
  "Sudoku 6",
  "Balance",
];
const search = (query: string) => searchNames(NAMES, query, (name) => name);

it("gives everything, in order, without a query", () => {
  expect(search("")).toEqual(NAMES);
  expect(search("  ")).toEqual(NAMES);
});

it("finds names typed without accents or spaces", () => {
  expect(search("doi cho")).toEqual(["Đổi chỗ"]);
  expect(search("ĐỔI")).toEqual(["Đổi chỗ"]);
  expect(search("hanoi")).toEqual(["Tháp Hà Nội"]);
  expect(search("sudoku6")).toEqual(["Sudoku 6"]);
});

it("puts the names that start with it first", () => {
  expect(search("khoi")).toEqual(["Khối", "Đếm khối"]);
});

it("forgives first letters only and small typos", () => {
  expect(search("thn")).toEqual(["Tháp Hà Nội"]);
  expect(search("sudku")).toEqual(["Sudoku 6"]);
  expect(search("balnace")).toEqual(["Balance"]);
  expect(search("sudoky")).toEqual(["Sudoku 6"]);
});

it("finds nothing for another name", () => {
  expect(search("xyz")).toEqual([]);
});
