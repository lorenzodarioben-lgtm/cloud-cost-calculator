# Deployment Notes

This project is designed to run as a static site.

## Recommended deployment

GitHub Pages is the simplest deployment target because the project does not need:

- a backend server
- a database
- server-side rendering
- environment variables
- build tooling

## GitHub Pages settings

Use these settings:

```text
Source: Deploy from a branch
Branch: main
Folder: /root
```

## Local preview

Use a static file server from the project root:

```bash
python -m http.server 8000
```

Then open:

```text
http://localhost:8000
```

## Validation before deploy

Run:

```bash
npm run stamp      # after any change to the site's files
npm run validate
```

Stamping marks a new release, so returning visitors get it instead of the copy
their browser keeps for offline use. Validation checks JavaScript syntax, runs
the Node test suite, and fails if the stamp is out of date.
