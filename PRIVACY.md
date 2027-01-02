# Better X - Control Panel for Twitter Privacy Policy

Better X does not collect or transmit personal data, browsing history, or X account content to the developer or any third party.

The extension uses Chrome sync storage for interface preferences selected by the user. For the optional unread-count feature, it stores one read-position marker and a bounded list of up to 200 read X post identifiers locally on the user's device. This data is not sent to the developer or any third party.

When the unread badge displays a question mark, Better X logs a diagnostic report in the browser console and keeps only the latest report in Chrome local storage. It records the time, extension version, timeline type, failure category, counts, and up to eight page summaries including timing, request source, method, status, temporary page numbers and whether a response was ignored. Reports exclude account details, post identifiers, post text, raw pagination cursors, URLs, headers and response bodies. Better X does not sync or transmit reports. Select **Diagnostics** at the bottom right of the extension popup to inspect, copy or clear the saved report.

The content scripts only run on `x.com` and `twitter.com` to adjust selected interface elements. When unread counting is enabled, Better X may request additional Following timeline pages directly from X until it finds the locally stored read-position marker or reaches the 100-unread threshold. On first use, it may request one additional page to establish a persistent boundary immediately after the initial unread window. Timeline responses are processed in memory and are not retained or transmitted elsewhere.
