# SpeedCrunch Web

[Open the calculator](https://io614.github.io/speedcrunch_web/)

An independent, browser-based scientific calculator inspired by [SpeedCrunch](https://www.speedcrunch.org/). The interface uses vanilla JavaScript, with [math.js](https://mathjs.org/) in a dedicated Web Worker. The production build consists entirely of static files, including fonts and icons.

## Using the calculator

Enter an expression and press Enter or the equals key. The preview leaves variables and history untouched. Click an old expression to recall it, click a result to insert it, or use the copy icon.

| Expression | Purpose |
| --- | --- |
| `r = 5` then `pi * r^2` | Define a variable and calculate circle area |
| `f(x) = x^2 + 1` then `f(3)` | Define and reuse a function |
| `ans / 2` | Use the previous answer with its stored precision |
| `sin(30)` in DEG mode or `sin(pi/6)` in RAD mode | Calculate a sine |
| `90 km/h to m/s` or `2 [m] -> [cm]` | Convert units |
| `average(1; 2; 3)` | Separate arguments with semicolons or commas |
| `det({{1;2};{3;4}})` | Calculate a matrix determinant |
| `0xff & 0x0f` | Use bitwise operators |

Use ↑ and ↓ to recall expressions, Tab to complete a name, Esc to dismiss suggestions or clear the editor, and Ctrl+K (⌘K on macOS) to search the reference.

The browser stores history, definitions and preferences in local storage. Clearing history retains variables and `ans`. Use **Settings → Reset calculator data** to remove them too. Settings also lets you export history to a text file.

## Precision and compatibility

Real decimal calculations use 64 significant digits internally. Settings offers up to 50 displayed significant digits. Decimal integers of up to 64 digits are displayed in full. Complex numbers and some specialized operations use standard JavaScript floating point. Nondecimal base settings apply to integers. Calculations have a five-second time limit.

This project implements common SpeedCrunch workflows with a separate parser and engine. Some syntax and functions differ from the desktop app. Desktop session files, custom units, dockable panes and the formula book are outside the current feature set.

## Development and hosting

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
npm test
npm run build
npm run preview
```

The production build uses relative asset paths. Serve the contents of `dist/` over HTTP or HTTPS, including at a subdirectory. Opening the HTML via a file URL can block the worker.

For GitHub Pages, choose **Settings → Pages → Source → GitHub Actions**. The [deployment workflow](.github/workflows/pages.yml) runs tests, builds and deploys on pushes to `main`. There are no API keys or backend services.

Icons come from [Lucide](https://lucide.dev/). [Inter](https://rsms.me/inter/) and [JetBrains Mono](https://www.jetbrains.com/lp/mono/) are bundled via Fontsource.
