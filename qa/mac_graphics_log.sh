#!/bin/bash
# What macOS wrote about the graphics chip and the browser in the last minutes, for a check that failed on GitHub.
#   qa/mac_graphics_log.sh [MINUTES]
reports=/Library/Logs/DiagnosticReports
echo '== reports of crashes and of a graphics chip that was reset'
{ find ~/Library/Logs/DiagnosticReports -name '*.ips' -print0 2>/dev/null | xargs -0 ls -t 2>/dev/null | grep -E 'WebKit|Chrom' | head -3
  sudo ls -tr "$reports" | grep -E 'gpuRestart|gpuEvent' | sed "s|^|$reports/|" | head -2; } | while read -r file; do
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
echo "$(wc -l < "$log") lines about graphics or memory, of which $(grep -ciE "$bad" "$log") tell of trouble."
# What came first is the cause. A chip that is reset can go on writing many thousand lines.
grep -iE "$bad" "$log" | cut -c1-260 > "$log.bad"
echo 'The first of those:'
head -60 "$log.bad"
echo 'The last of those:'
tail -15 "$log.bad"
echo 'Ends of the graphics process of the browser:'
grep -E 'exiting with signal|Formulating fatal' "$log" | cut -c1-200 | head -10
exit 0
