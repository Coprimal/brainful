// The words of one language, a file for each part of the site (lang/README.md).
export default import.meta.glob<Record<string, string>>("./*.json", {
  import: "default",
});
