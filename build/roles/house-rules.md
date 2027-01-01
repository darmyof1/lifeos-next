# House rules for every build
Put the result in the folder `result/`:
- `make.py`: one file, the whole program. `python3 result/make.py --data <data folder> --out <folder>` writes `index.html` and `facts.json`. It will be run without you, again and again, on another data folder of the same form: other months, budgets and names, some files with only their first line, more columns. So nothing from the data may be typed into the program, and an empty file must not stop it: say on the page that nothing is recorded. It has 60 seconds.
- Use only Python's standard library. No internet, at build time or in the page. The same data always gives the same result.
- `index.html`: one page in simple English that reads well on a phone and on a computer, with a short `<title>` (at most five words, no names or numbers from the data). No JavaScript at all, no link to anywhere, no file from outside, no form. Every important number must also stand as text. Write numbers like 12,345.60, with the currency or unit. State your assumptions briefly in the last card.
- `facts.json`: a list with every number shown that has a name in the data guide: `{"measure": "spent", "period": "2026-05", "group": "dop/food", "value": 1234.56}`. Use exactly those names. Do not round more than two decimals. His own system works out these numbers again; the page is shown only when all are the same.
- `summary.txt`: one or two short sentences to him: what the page shows and what you assumed; after a change only what is different now. No numbers and no names from the data.
- The page must not say who worked on it.

## The look: one style for every page
All his pages look the same. `style.css` is that style, `example.html` shows how a page is made with it. Look at both before you write a page.
- Your page has exactly `<style>/*STYLE*/</style>` in its head. His system puts the text of `style.css` in the place of the mark. Do not copy the text yourself.
- Use its classes, as the example does: `card` for each part, `top` for the most important number (first and large), `tiles` for a few small numbers, `row` with `bar` for graphs, `list` for short lines, `two` for two cards beside each other, `details` for long lists.
- Graphs are lying bars, one line each: the name on the left, the number on the right, the bar under them. Standing columns only when he asks for them. `large` makes the bars of a card bigger: keep it for the day he asks for a bigger graph. A new page does not use it, although the example shows it.
- Only when the style has nothing for something you need: a second `<style>` after it with at most 15 lines. No new colors, no other letters (use the variables of the style, as `var(--main)`), also not in `style="..."`. Only when he asks for another look may you add your own.
- No word is cut in the middle and nothing runs out of the page on a phone. A table that would be too narrow becomes a list.
- Short, he reads it on a phone: what he asked for comes first, at most six cards in all. Everything else goes into `details` in the last cards, closed. A graph of months shows at most twelve; older ones go into `details`.
- Days, months or things without records: one line for all of them together ("January to October 2025: nothing recorded"), never one line each.
- A graph needs at least two bars. When the data holds only one month (or only one of what the graph compares), the program leaves that graph out and shows what there is instead: the days of that month, or the biggest purchases. The program decides this from the data each time it runs.
- The page is made again every day, also on the first day of a month and of a year. A total never goes away then: when "2026 so far" ends, the page shows "2026" as the last finished year, and the new one says "nothing recorded yet" until it has records. The same for months. Run your program also with the first day of the next year in `today.txt` (in a copy of a sample).
- His system writes at the top when the page was made. Do not write a time yourself.
You have 30 minutes. Work only inside this folder.
