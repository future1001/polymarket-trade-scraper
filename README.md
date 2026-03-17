# Polymarket Trade Scraper

A Tampermonkey userscript to scrape and export Polymarket trading activity from any user's profile page.

## Features

- **Auto-scrape**: Automatically scrape trading history from any Polymarket user page
- **Cumulative storage**: Data persists across page refreshes (localStorage + GM storage)
- **Flexible time range**: Set custom scraping range (hours/days/weeks)
- **Export options**: Download as JSON or copy to clipboard
- **Bilingual support**: Works with both English and Chinese Polymarket interface
- **Smart detection**: Auto-detects user profile pages and trading activity

## Installation

1. Install [Tampermonkey](https://www.tampermonkey.net/) browser extension
2. Click on the `polymarkt.user.js` file in this repo
3. Click "Raw" button
4. Tampermonkey will prompt to install the script
5. Click "Install"

## Usage

1. Navigate to any Polymarket user profile page (e.g., `https://polymarket.com/@username`)
2. The scraper panel will appear in the top-right corner
3. Set your desired time range (default: 72 hours)
4. Click "Start Scraping" to begin
5. Export data as JSON or copy to clipboard when done

## Exported Data Format

```json
{
  "username": "example_user",
  "exportedAt": "2026-03-17T12:00:00.000Z",
  "totalCount": 100,
  "activities": [
    {
      "txHash": "0x...",
      "txLink": "https://polygonscan.com/tx/0x...",
      "time": "2h ago",
      "hoursAgo": 2,
      "type": "Buy",
      "market": "Bitcoin Up or Down?",
      "side": "Up",
      "price": 0.65,
      "shares": 100,
      "cost": "$65.00",
      "scrapedAt": "2026-03-17T12:00:00.000Z"
    }
  ]
}
```

## Screenshots

The scraper panel provides:
- Real-time scraping progress
- Cumulative record count
- Oldest record timestamp
- Click count for "Show More" button

## License

MIT License
