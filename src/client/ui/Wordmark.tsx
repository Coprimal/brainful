import "./ui.css";

const NAME = "Brainful";

/** The name with each letter in a logo color; screen readers get one word. */
export function Wordmark() {
  return (
    <span class="wordmark">
      <span class="sr-only">{NAME}</span>
      <span aria-hidden="true">
        {[...NAME].map((letter) => (
          <span key={letter} class="wordmark__letter">
            {letter}
          </span>
        ))}
      </span>
    </span>
  );
}
