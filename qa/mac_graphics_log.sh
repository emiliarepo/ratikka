#!/bin/bash
# What macOS wrote about the graphics chip and the browser in the last minutes, for a check that failed on GitHub.
#   qa/mac_graphics_log.sh [MINUTES]
reports=/Library/Logs/DiagnosticReports
echo '== reports of crashes and of a graphics chip that was reset'
{ sudo ls -t "$reports" | grep -E 'gpuRestart|gpuEvent|WebKit|Chrom' | sed "s|^|$reports/|"
  find ~/Library/Logs/DiagnosticReports -type f 2>/dev/null; } | head -4 | while read -r file; do
  echo "-- $file"
  case "$file" in
    *.ips) sudo python3 "$(dirname "$0")/crash_stack.py" "$file";;
    *) sudo head -c 3000 "$file";;
  esac
  echo
done
echo "== system log, the last ${1:-15} minutes"
log=$(mktemp)
# Every Mac writes these, also one that works.
usual='sandbox.reporting|has crashed 0 time|AppleMobileFileIntegrity|cameracapture|ActiveSoft'
sudo log show --last "${1:-15}m" --style compact --predicate '(process CONTAINS "WebKit" OR process CONTAINS "Chrom" OR process == "kernel" OR process CONTAINS "MTL" OR process == "ReportCrash") AND (eventMessage CONTAINS[c] "gpu" OR eventMessage CONTAINS[c] "metal" OR eventMessage CONTAINS[c] "paravirt" OR eventMessage CONTAINS[c] "memorystatus" OR eventMessage CONTAINS[c] "jetsam" OR eventMessage CONTAINS[c] "crash")' 2>&1 | grep -vE "$usual" > "$log" || echo 'the log could not be read'
bad='error|lost|restart|reset|hang|hung|timeout|timed out|exceed|kill|jetsam|fault|invalid|crash|incomplete'
echo "$(wc -l < "$log") lines about graphics or memory, of which $(grep -ciE "$bad" "$log") tell of trouble. The last of those:"
grep -iE "$bad" "$log" | cut -c1-300 | tail -80
exit 0
