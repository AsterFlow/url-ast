---
aside: false
---

# Playground

Try a template on a URL and see what your code would receive. The page runs the browser build of url-ast, and what you type stays in your browser.

<Playground />

## How to read the board {#what-the-results-show}

Each parameter has one color. The lines go from its place in the template to its text in the URL, and from there to the value your code receives.

- **Point at a piece** to highlight its path.
- **Change the type** in a card to rewrite the template.
- **A dashed border** means the URL did not bring the value: it is a default, or it is absent.
- **Red** marks a value or a piece of the template that was refused.

Fixed text in the path is not compared, so any URL of the same shape gives values. The page [Use with a router or server](/guide/server) explains why.
