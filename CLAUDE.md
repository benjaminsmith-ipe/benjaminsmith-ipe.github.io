# CLAUDE.md - AI Assistant Guide

## Project Overview

This is a **Jekyll-based static website** using the [Beautiful Jekyll](https://beautifuljekyll.com) theme (v5.0.0) by Dean Attali. It is deployed via **GitHub Pages** and serves as a personal blog/website.

## Tech Stack

- **Static site generator:** Jekyll 3.8
- **Markdown processor:** kramdown with GFM (GitHub Flavored Markdown)
- **Syntax highlighting:** Rouge
- **CSS framework:** Bootstrap 4.4.1
- **JavaScript:** jQuery 3.5.1 (slim), Popper.js
- **Icons:** Font Awesome 5.12.1
- **Fonts:** Google Fonts (Lora, Open Sans)
- **Ruby dependencies:** Managed via Bundler (`Gemfile` / `beautiful-jekyll-theme.gemspec`)

## Directory Structure

```
.
├── _config.yml              # Main Jekyll site configuration
├── _posts/                  # Blog posts (YYYY-MM-DD-title.md format)
├── _layouts/                # HTML page templates
│   ├── base.html            # Root template (head, nav, footer, scripts)
│   ├── default.html         # Extends base with content wrapper
│   ├── page.html            # Standard page layout
│   ├── post.html            # Blog post layout (meta, tags, comments, nav)
│   ├── home.html            # Blog index with post previews and pagination
│   └── minimal.html         # Minimal layout (no navbar/footer)
├── _includes/               # Reusable HTML partials
│   ├── head.html            # <head> with meta/SEO/Open Graph tags
│   ├── nav.html             # Navigation bar
│   ├── header.html          # Page header with cover images
│   ├── footer.html          # Site footer
│   ├── footer-scripts.html  # Script loading
│   ├── comments.html        # Comment system dispatcher
│   ├── social-share.html    # Social media sharing buttons
│   ├── social-networks-links.html  # Footer social links
│   ├── search.html          # Post search functionality
│   └── (analytics/comment provider includes)
├── _data/                   # YAML data files
│   └── ui-text.yml          # Multi-language UI strings
├── assets/
│   ├── css/                 # Stylesheets (beautifuljekyll.css is the main one)
│   ├── js/                  # JavaScript (beautifuljekyll.js is the main one)
│   └── img/                 # Images
├── docs/                    # Documentation (excluded from build)
├── Gemfile                  # Ruby dependency declaration
├── beautiful-jekyll-theme.gemspec  # Gem specification
├── staticman.yml            # Staticman comments configuration
├── index.html               # Homepage
├── aboutme.md               # About page
├── tags.html                # Tag index page
├── feed.xml                 # RSS feed template
└── 404.html                 # Custom error page
```

## Build & Development

### Local Development

```bash
# Install dependencies
bundle install

# Serve locally with live reload
bundle exec jekyll serve

# Build the site (output goes to _site/)
bundle exec jekyll build
```

### CI/CD

GitHub Actions workflow (`.github/workflows/ci.yml`) runs on push and pull requests:
- Uses `jekyll/builder:3.8` Docker container
- Builds with `jekyll build --future` (includes future-dated posts)
- Output: `_site/` directory (gitignored)

### Deployment

The site deploys automatically to GitHub Pages. The repository name follows the `{username}.github.io` pattern for automatic deployment.

## Key Conventions

### Blog Posts

- **Location:** `_posts/`
- **Naming:** `YYYY-MM-DD-title.md` (e.g., `2020-02-26-flake-it-till-you-make-it.md`)
- **Permalink pattern:** `/:year-:month-:day-:title/`
- **Pagination:** 5 posts per page

### YAML Front Matter

Every page/post must include YAML front matter between `---` delimiters. Common parameters:

```yaml
---
layout: post          # post | page | home | minimal | default
title: "Post Title"   # Required
subtitle: "Optional subtitle"
cover-img: /assets/img/path.jpg       # Full-width header image
thumbnail-img: /assets/img/thumb.png  # Thumbnail in post list
share-img: /assets/img/share.jpg      # Image for social sharing
tags: [tag1, tag2]                    # Post tags
comments: true                        # Enable/disable comments
social-share: true                    # Enable/disable share buttons
---
```

Posts default to `layout: post` with `comments: true` and `social-share: true` (set in `_config.yml` defaults).

### Layout Hierarchy

```
base.html → default.html → page.html
                          → post.html
                          → home.html
           → minimal.html
```

`base.html` is the root template containing the HTML skeleton, navbar, footer, and all shared CSS/JS dependencies.

### Naming Conventions

- **CSS/JS files:** `beautifuljekyll.*` prefix for theme files
- **Include files:** Hyphenated lowercase (e.g., `footer-scripts.html`, `social-networks-links.html`)
- **Images:** Stored in `assets/img/`
- **External dependencies:** Loaded via CDN with SRI (Subresource Integrity) hashes

### Template Patterns

- **Liquid templating:** `{% if %}`, `{% for %}`, `{{ variable }}`, `{% include %}`
- **Config access:** `site.*` for `_config.yml` values, `page.*` for front matter
- **Fallback chains:** Templates use `| default:` filters for graceful degradation
- **Conditional includes:** Comment/analytics providers loaded based on config presence

## Configuration

All site-wide settings are in `_config.yml`. Key sections:

| Section | Purpose |
|---------|---------|
| Required options | Site title, author name |
| Navbar links | Navigation menu structure (supports dropdowns) |
| Social network links | Footer social media icons |
| Colours | Theme color customization (navbar, page, text, footer) |
| Web analytics | Google Analytics, Cloudflare, GTM, Matomo |
| Comments | Disqus, Facebook, Utterances, Staticman, giscus |

## Optional Integrations

The theme supports (all configured via `_config.yml`):

- **Comments:** Disqus, Facebook Comments, Utterances, Staticman v3, giscus
- **Analytics:** Google Analytics (gtag.js), Cloudflare Analytics, Google Tag Manager, Matomo
- **Social sharing:** Twitter, Facebook, LinkedIn, VK
- **Social footer links:** 25+ social networks supported

## Testing

There is no automated test suite. Quality assurance relies on:
- Successful Jekyll build in CI (GitHub Actions)
- Manual review of generated pages

## Files Excluded from Build

Defined in `_config.yml`:
- `CHANGELOG.md`, `CNAME`, `Gemfile`, `Gemfile.lock`, `LICENSE`, `README.md`, `screenshot.png`, `docs/`

## Gitignored Files

- `_site/` (build output)
- `.sass-cache/`
- `Gemfile.lock`
- `beautiful-jekyll-theme-*.gem`
- OS files (`.DS_Store`, `Thumbs.db`)

## Common Tasks

### Adding a New Blog Post

1. Create `_posts/YYYY-MM-DD-your-title.md`
2. Add YAML front matter with at minimum `layout: post` and `title`
3. Write content in Markdown (GFM supported)
4. Optionally add images to `assets/img/` and reference them

### Adding a New Page

1. Create a `.md` file in the root directory
2. Add YAML front matter with `layout: page` and `title`
3. Add a link in `_config.yml` under `navbar-links` if it should appear in navigation

### Modifying Theme Styles

- Main stylesheet: `assets/css/beautifuljekyll.css`
- Theme colors are set via CSS custom properties injected from `_config.yml` values
- Custom CSS can be added via the `site-css` config option

### Modifying Theme Behavior

- Main JavaScript: `assets/js/beautifuljekyll.js`
- Uses a `BeautifulJekyllJS` singleton object pattern
- Custom JS can be added via the `site-js` config option
