"""Буквы дактильного алфавита РЖЯ для эксперимента.

Динамические буквы взяты из статьи Bukva (arXiv:2410.08675): 25 букв
показываются статически, 8 — динамически: Д, Ё, З, Й, Ц, Щ, Ъ, Ь.
Динамические буквы в эксперимент не входят: признаки одного кадра
не описывают движение.
"""

ALL_LETTERS = "АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ"
DYNAMIC_LETTERS = "ДЁЗЙЦЩЪЬ"
STATIC_LETTERS = "".join(c for c in ALL_LETTERS if c not in DYNAMIC_LETTERS)

assert len(ALL_LETTERS) == 33 and len(DYNAMIC_LETTERS) == 8 and len(STATIC_LETTERS) == 25
