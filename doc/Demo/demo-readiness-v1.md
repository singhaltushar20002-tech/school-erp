# Demo readiness: enhancements

Analysis date: 24 Dec 2026.

Source: the saved notes in this file, formatted to match `doc/Demo/demo-readiness-v0.md`. No requirement was added or changed.

## Summary

**Three enhancement areas remain for demo readiness:** the student directory record, school admin setup, and the teacher dashboard.

- **Student directory:** the student record needs a Medical Details section, extra Details fields (Subject Stream, Adhar Number, Board, Transportation type and Vehicle Number), expandable Parents and Guardians and Results entries, and in-page document preview.
- **School admin platform:** each field's naming should be an input at new school setup, and a school should support one or more boards.
- **Teacher platform/dashboard:** Board should show on each assigned class in Today's sections, Academic Setup - Classes & sections should list only assigned classes, and a teacher should be able to apply for leave and invite a substitute for the classes on the leave day.

## Scorecard

| # | Demo enhancement | Area |
|---|---|---|
| 1a | Separate `Medical Details` section: Blood group, height, eye vision, weight, Disability (if any) | Student directory |
| 1c | `Details` section: Subject Stream, Adhar Number, Board | Student directory |
| 1d | `Parents and Guardians` entries expandable: Occupation, Address, Income, email, Adhar Details | Student directory |
| 1e | `Results` entries expandable: individual subject grades, position in section and class, instead of consolidated grade | Student directory |
| 1f | Uploaded documents in `Documents` preview-able on the website | Student directory |
| 1g | `Details` section: Transportation type (School Transport/Self) and Vehicle Number (School Transport: mandatory; Self: optional) | Student directory |
| 2a | Each field's naming is an input at new school setup, so a school can use its own field names | School admin platform |
| 2b | Support multiple (1 or more) boards for each school | School admin platform |
| 3a | Board visible on each assigned class in `Today's sections` on the dashboard | Teacher platform/dashboard |
| 3b | `Academic Setup - Classes & sections` shows only assigned classes | Teacher platform/dashboard |
| 3c | Teacher can apply for leave and invite a substitute for the classes on the leave day | Teacher platform/dashboard |

## Evidence per area

### Student directory (`Dashboard -> Student -> Student Directory`)

- **Medical Details (1a):** Add a separate section with student `Medical Details`: Blood group, height, eye vision, weight, Disability (if any).
- **Details (1c):** Add the following in the `Details` section: Subject Stream, Adhar Number, Board.
- **Parents and Guardians (1d):** Entries in the `Parents and Guardians` section should be expandable to show: Occupation, Address, Income, email, Adhar Details.
- **Results (1e):** The `Results` section should have expandable entries with details of individual subject grades, along with position in section and class, instead of consolidated grade.
- **Documents (1f):** Uploaded documents in the `Documents` section should be preview-able on the website itself as well.
- **Transport on the record (1g):** The `Details` section should show the Transportation type (School Transport/Self) and Vehicle Number (If School Transport -> mandatory, if self -> optional).

### School admin platform (`School Admin Platform Enhancements`)

- **Field naming (2a):** Each field's naming should be an input at the new school setup for ease in adheering custom field names as per school's requirement.
- **Boards (2b):** We will be supporting multiple (1 or more) boards for each school.

### Teacher platform/dashboard (`Teacher Platform/Dashboard Enhancement`)

- **Today's sections (3a):** Board should be visible on each assigned class in `Today's sections` segment on the dashboard screen.
- **Classes & sections (3b):** in `Academic Setup - Classes & sections`, only assigned classes should be visible.
- **Leave and substitute (3c):** Teacher should be able to apply for leave and should be able to invite a substitute for the classes on the leave day.

## Working points, in priority order

**First: student directory.**

1. Add a separate `Medical Details` section: Blood group, height, eye vision, weight, Disability (if any) (item 1a).
2. Add Subject Stream, Adhar Number and Board in the `Details` section (item 1c).
3. Make `Parents and Guardians` entries expandable to show Occupation, Address, Income, email and Adhar Details (item 1d).
4. Make `Results` entries expandable with individual subject grades and position in section and class, instead of consolidated grade (item 1e).
5. Make uploaded documents in `Documents` preview-able on the website (item 1f).
6. Show Transportation type (School Transport/Self) and Vehicle Number in `Details` (School Transport: mandatory; Self: optional) (item 1g).

**Second: school admin platform.**

7. Make each field's naming an input at new school setup, so the school can use its own field names (item 2a).
8. Support multiple (1 or more) boards for each school (item 2b).

**Third: teacher platform/dashboard.**

9. Show Board on each assigned class in `Today's sections` on the dashboard (item 3a).
10. Show only assigned classes in `Academic Setup - Classes & sections` (item 3b).
11. Let a teacher apply for leave and invite a substitute for the classes on the leave day (item 3c).
