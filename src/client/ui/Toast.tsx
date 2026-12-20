import { useEffect, useState } from "preact/hooks";
import "./ui.css";

type Item = { id: number; message: string; leaving: boolean };

const EXIT_MS = 200; // a little over --dur-fast
let items: Item[] = [];
let nextId = 1;
const listeners = new Set<(list: Item[]) => void>();

function publish(next: Item[]) {
  items = next;
  for (const listener of listeners) listener(items);
}

function dismiss(id: number) {
  publish(items.map((i) => (i.id === id ? { ...i, leaving: true } : i)));
  setTimeout(() => publish(items.filter((i) => i.id !== id)), EXIT_MS);
}

/** Shows a message; callable from anywhere once a <Toaster /> is mounted. */
export function toast(message: string, durationMs = 3500): void {
  const id = nextId++;
  publish([...items, { id, message, leaving: false }]);
  setTimeout(() => dismiss(id), durationMs);
}

function ToastItem({ item }: { item: Item }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    // Two frames so the closed state is painted and the transition runs.
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setShown(true));
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, []);
  return (
    <div class={shown && !item.leaving ? "toast toast--in" : "toast"}>
      {item.message}
    </div>
  );
}

export function Toaster() {
  const [list, setList] = useState(items);
  useEffect(() => {
    listeners.add(setList);
    setList(items);
    return () => {
      listeners.delete(setList);
    };
  }, []);
  return (
    <div class="toaster" role="status" aria-live="polite">
      {list.map((item) => (
        <ToastItem key={item.id} item={item} />
      ))}
    </div>
  );
}
