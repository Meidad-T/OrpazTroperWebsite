"""One-off: put the OFFSCRIPT video under "Video Production & Editing Projects" on the Classic Projects page.
Usage: python3 -I add_classic_video.py <site>/projects/index.html   (safe to re-run)"""
import sys

p = sys.argv[1]
h = open(p, encoding="utf-8").read()
if 'data-yt="QiXZRIS69ek"' in h:
    print("already there")
    sys.exit(0)

anchor = '<h2 class="">Video Production &amp; Editing Projects</h2>'
i = h.find(anchor)
assert i > 0, "heading not found"
# end of the heading widget: the two </div> that close .h-heading__outer and .h-heading
j = h.find("</div>", i)
j = h.find("</div>", j + 6) + len("</div>")

block = """
<div class="pf-cvid">
  <div class="pf-cvid-frame" data-yt="QiXZRIS69ek" data-href="https://www.youtube.com/watch?v=QiXZRIS69ek" role="button" tabindex="0" aria-label="Play OFFSCRIPT Issue No. 001">
    <div class="pf-vframe wide"><img src="../media/offscript-issue-001.jpg" alt="OFFSCRIPT Issue No. 001" loading="lazy"><span class="pf-play">▶</span></div>
  </div>
  <div class="pf-cvid-text">
    <h3>OFFSCRIPT Issue No. 001</h3>
    <p>I made this video as part of an AI-digital campaign group project at Texas State University for the AI &amp; Automation course.</p>
    <p>Clips have been sourced from Pexels and the voiceover is AI-generated.</p>
  </div>
</div>
"""
h = h[:j] + block + h[j:]
open(p, "w", encoding="utf-8").write(h)
print("added")
