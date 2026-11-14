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
- **Double Encoding:** A second text can be encoded into the curvature of the branches (see [Curvature Encoding](#curvature-encoding)).
- **Adjustable Parameters:**
  - Branching angle
  - Length decay
  - Width decay
  - Minimum branch length and width
  - Branch curvature
- **Regrow switch:** Optionally apply parameter changes to the whole tree instead of only to newly typed characters.
- **Adjustable controls:** Use sliders or number fields. Decimal fields accept either a dot or comma, and out-of-range values are clamped to the allowed limits.
- **Responsive layout:** On phones, the tree and text field appear above the save and parameter controls. The canvas keeps its proportions and fits the screen width.
- **Adaptive view:** The tree scales to fit while keeping its trunk centered and near the bottom of the canvas.
- **Export Options:** Save the current tree as PNG or SVG.

---

## How to Use

1. Open `index.html` in a web browser or visit [the hosted app](https://pranislav.github.io/morse_tree).
2. Type letters, digits, and spaces in the branching text field. Spaces add a bar (`|`) to the tree. Typing anywhere outside a text field also goes to this field.
3. Edit the text directly; deleting a character rebuilds the tree from the remaining text.
4. Optionally type a second text into the curvature text field.
5. Adjust the tree using the sliders or number fields.
6. Select **Save PNG** or **Save SVG** to export the tree.

---

## Parameters

| Parameter         | Range | Description | Default |
|------------------|-------|-------------|---------|
| Branch angle | 0–180° | Angle between branches | 40° |
| Length decay | 0–2 | Multiplier applied to each new branch length | 0.7 |
| Width decay | 0–2 | Multiplier applied to each new branch width | 0.8 |
| Minimum length | 0–1 | Minimum branch length as a fraction of the trunk length | 0.1 |
| Minimum width | 0–1 | Minimum branch width as a fraction of the trunk width | 0.1 |
| Curvature | 0–0.5 | How far a bent branch bows out, as a fraction of its length (applies to the whole tree; 0.5 is a half circle) | 0.05 |

Each character remembers the parameter values it was typed with, so normally a change only affects characters typed afterwards. Turn on **Regrow whole tree on parameter change** to apply a change to every character and regrow the whole tree instead; a value that would make the branching text no longer fit is rejected. Curvature always applies to the whole tree.

---

## Curvature Encoding

The second text is translated into Morse code the same way as the first one: each letter ends with a bar (`|`) and each space adds one. Its symbols are then assigned to the branches in the order they grew (level by level, left to right), skipping the trunk:

- `.` = branch bends to the left
- `-` = branch bends to the right
- `|` = straight branch

A bent branch is a circular arc, and the branches growing from its tip continue smoothly from the direction the tip points in: that direction becomes their middle (straight) direction. Bends therefore add up along the tree and change where later branches grow, so whenever the curvature text or the curvature amount changes, the whole tree is regrown. If the branching text would no longer fit, the change is rejected. Small curvature values leave the most room.

The tree needs at least as many branches as the second text has symbols; the status line below the text fields shows how many are used or still missing.

## Clash Detection

A new branch is not grown if it would come closer than a small clearance to an existing branch (other than its parent). In that case the tip stops growing and the symbol moves on to the next tip. Branches are stored as short polyline pieces in a spatial grid, so each new branch is compared only with pieces close to it, which keeps regrowing large trees fast. Sibling branches share their starting point, so they only clash if they cross or their outer halves come too close.

---

## Input Limitations

- Case-insensitive: There is no difference between uppercase and lowercase letters.
- Standard English letters and digits are supported.
- Diacritics (accents, umlauts, etc.) are ignored.


---

## License

MIT License. Free to use and modify.
