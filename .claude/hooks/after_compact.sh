#!/usr/bin/env bash
# R-87: после сжатия чата — не работать по пересказу. Вывод этого скрипта Claude Code добавляет в контекст (SessionStart, source=compact).
cd "${CLAUDE_PROJECT_DIR:-.}" 2>/dev/null || true
echo "== R-87: чат только что сжат. Пересказ выше — не источник. До продолжения работы:"
echo "1) Перечитай свод правил: Akrix Tree (или calc/inbox/APPROVED.md в akrix-soft, если есть доступ) и плейбук (последний присланный Tree main)."
echo "2) Перечитай свою рабочую записку STATE/<твой чат>.md (нет — создай по STATE/README.md)."
echo "3) Открой свою задачу в Akrix Tree (поле chat — дословные слова Дмитрия)."
echo "4) Версии, числа, ветки, PR и решения Дмитрия сверь с кодом, git и файлами. Не сходится — спроси, не действуй."
echo "5) В первом ответе после сжатия коротко назови, что перечитано и что сверено."
echo
echo "== git: $(git rev-parse --abbrev-ref HEAD 2>/dev/null) · $(git log -1 --format='%h %s' 2>/dev/null)"
git status -s 2>/dev/null | head -20
echo
echo "== Рабочие записки чатов (STATE/):"
for f in STATE/*.md; do
  [ -f "$f" ] || continue
  [ "$(basename "$f")" = README.md ] && continue
  echo "---- $f"
  head -c 6000 "$f"; echo
done
exit 0
