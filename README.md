# Text to Tree Encoder

A simple interactive web app that encodes text into a growing tree. Each letter is translated into Morse code, and the tree grows from dots (`.`), dashes (`-`), and bars (`|`). Adjust the tree as it grows, then save it as an image.

---

## Motivation

The idea of this project is to create an encoding of natural language in form of a visual art . Output of this app can be used as is or as a template for painting or drawing. 
For example, the provided `drawing.png` encodes the sentence:  
*"If pictures were music, this one would have lyrics."* 

---

## Features

- **Dynamic Tree Growth:** Type letters or digits and watch the tree grow in real time.
- **Text editing:** Edit or delete characters anywhere in the text field. Backspace also undoes the last character when the canvas has focus.
- **Morse Encoding:** Each character is translated into Morse code (`.` = left+straight, `-` = right+straight, `|` = all three branches).
- **Hidden Layer:** The tree can carry more than one message (see [Hidden Layer](#hidden-layer)).
- **Adjustable Parameters:**
  - Branching angle
  - Length decay
  - Width decay
  - Minimum branch length and width
- **Regrow switch:** Optionally apply parameter changes to the whole tree instead of only to newly typed characters.
- **Allow clashes:** Optionally let branches overlap instead of skipping tips that would clash (see [Clash Detection](#clash-detection)).
- **Adjustable controls:** Use sliders or number fields. Decimal fields accept either a dot or comma, and out-of-range values are clamped to the allowed limits.
- **Responsive layout:** On phones, the tree and text field appear above the save and parameter controls. The canvas keeps its proportions and fits the screen width.
- **Adaptive view:** The tree scales to fit while keeping its trunk centered and near the bottom of the canvas.
- **Export Options:** Save the current tree as PNG or SVG.

---

## How to Use

1. Open `index.html` in a web browser or visit [the hosted app](https://pranislav.github.io/Talking-Tree).
2. Type letters, digits, and spaces in the branching text field. Spaces add a bar (`|`) to the tree. Typing anywhere outside a text field also goes to this field.
3. Edit the text directly; deleting a character rebuilds the tree from the remaining text.
4. Adjust the tree using the sliders or number fields.
5. Select **Save PNG** or **Save SVG** to export the tree.

---

## Parameters

| Parameter         | Range | Description | Default |
|------------------|-------|-------------|---------|
| Branch angle | 0–180° | Angle between branches | 40° |
| Length decay | 0–2 | Multiplier applied to each new branch length | 0.7 |
| Width decay | 0–2 | Multiplier applied to each new branch width | 0.8 |
| Minimum length | 0–1 | Minimum branch length as a fraction of the trunk length | 0.1 |
| Minimum width | 0–1 | Minimum branch width as a fraction of the trunk width | 0.1 |

Each character remembers the parameter values it was typed with, so normally a change only affects characters typed afterwards. Turn on **Regrow whole tree on parameter change** to apply a change to every character and regrow the whole tree instead; a value that would make the branching text no longer fit is rejected.

---

## Hidden Layer

Branching is not the only thing a tree can say. A second text can be hidden in the shape of the branches, so the same drawing reads differently to those who know where to look.

You won't find a field for it on the page, and that is on purpose: a hidden message stops being hidden once every visitor is invited to write one.
## Clash Detection

A new branch is not grown if it would come closer than a small clearance to an existing branch (other than its parent). In that case the tip stops growing and the symbol moves on to the next tip. Branches are stored as short polyline pieces in a spatial grid, so each new branch is compared only with pieces close to it, which keeps regrowing large trees fast. Sibling branches share their starting point, so they only clash if they cross or their outer halves come too close.

Turn on **Allow clashes** to switch this off: every symbol then grows on the next tip, even if its branches cross or overlap others. The tree is regrown whenever the switch changes. Turning clashes back off is rejected if the branching text would no longer fit.

---

## Input Limitations

- Case-insensitive: There is no difference between uppercase and lowercase letters.
- Standard English letters and digits are supported.
- Diacritics (accents, umlauts, etc.) are ignored.


---

## License

MIT License. Free to use and modify.
