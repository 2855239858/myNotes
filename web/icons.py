"""Small, dependency-free line illustrations for navigation."""
PATHS = {
    'home': 'M3 4H10V11H3ZM14 4H21V11H14ZM3 15H10V21H3ZM14 15H21V21H14Z',
    'code': 'M7 7L2 12L7 17M17 7L22 12L17 17M14 4L10 20',
    'network': 'M9 3H15V9H9ZM2 16H8V21H2ZM16 16H22V21H16ZM12 9V13M5 16V13H19V16',
    'stream': 'M2 7C8 0 14 14 22 7M2 12C8 5 14 19 22 12M2 17C8 10 14 24 22 17',
    'labs': 'M8 3H16M10 3V9L3 19Q2 21 5 21H19Q22 21 21 19L14 9V3M7 14H17',
    'edit': 'M14 5L19 10M4 20L5 15L17 3Q18 2 19 3L21 5Q22 6 21 7L9 19ZM14 20H21',
    'book': 'M12 6C9 4 5 4 2 5V19C6 18 9 18 12 20C15 18 18 18 22 19V5C18 4 15 4 12 6V20',
    'chevron': 'M6 9L12 15L18 9',
    'next': 'M9 6L15 12L9 18',
    'arrow': 'M4 12H20M14 6L20 12L14 18',
    'back': 'M20 12H4M10 6L4 12L10 18',
    'external': 'M5 19L19 5M7 5H19V17',
    'search': 'M17 10.5A6.8 6.8 0 1 1 3.4 10.5A6.8 6.8 0 1 1 17 10.5M15 15L21 21',
    'close': 'M5 5L19 19M19 5L5 19',
    'lock': 'M7 10V7A5 5 0 0 1 17 7V10M6 10H18Q20 10 20 12V19Q20 21 18 21H6Q4 21 4 19V12Q4 10 6 10M12 14V17',
    'clock': 'M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12M12 6V12L16 14',
    'atom': 'M5 5C10 0 25 15 20 20C15 25 0 10 5 5ZM5 20C0 15 15 0 20 5C25 10 10 25 5 20ZM13 12.5A.5 .5 0 1 1 12 12.5A.5 .5 0 1 1 13 12.5',
    'layers': 'M2 7L12 2L22 7L12 12ZM2 12L12 17L22 12M2 17L12 22L22 17',
    'list': 'M3 6H4M8 6H21M3 12H4M8 12H21M3 18H4M8 18H21',
    'download': 'M12 3V15M7 10L12 15L17 10M4 15V20H20V15',
    'play': 'M7 4L20 12L7 20Z',
    'copy': 'M9 8H20V21H9ZM5 16H4V3H15V4',
    'check': 'M4 13L9 18L20 6',
    'pin': 'M6 3H18V21L12 17L6 21Z',
    'up': 'M5 12L12 5L19 12M12 5V20',
}


def icon(name):
    return (f'<svg class="icon" viewBox="0 0 24 24" fill="none" aria-hidden="true" '
            f'stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" '
            f'stroke-linecap="round"><path d="{PATHS[name]}"/></svg>')


LOGO = """<svg class="mark" viewBox="0 0 34 34" fill="none" aria-hidden="true">
<rect x="2" y="3" width="30" height="29" rx="7" fill="currentColor"/>
<path d="M7 10Q12 9 16 12V25Q12 22 7 23ZM27 10Q22 9 18 12V25Q22 22 27 23Z" fill="var(--paper)"/>
<path d="M23 6V16L25 14L27 16V6Z" fill="#f5a961"/></svg>"""
