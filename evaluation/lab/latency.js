function latencyPlot(run) {
  const samples = run.requested_models.map((m) => run.metrics[m].router_latency.samples_ms);
  if (!samples.some((s) => s.length)) return '<p>No successful provider-router timings recorded.</p>';
  const max = Math.max(1000, Math.ceil(Math.max(...samples.flat()) / 1000) * 1000);
  const tracks = samples
    .map((series, i) => {
      const label = i === 0 ? 'Command A+' : 'North Experimental';
      const median = run.metrics[run.requested_models[i]].router_latency.median_ms;
      return (
        '<div class="sample-row"><span>' +
        label +
        '</span><div class="sample-track" aria-label="' +
        label +
        ' latency samples in milliseconds: ' +
        series.join(', ') +
        '">' +
        series.map((v) => '<i style="left:' + (100 * v) / max + '%" title="' + v + ' ms"></i>').join('') +
        '</div><b>' +
        (median == null ? '—' : Number(median / 1000).toFixed(2) + ' s') +
        '</b></div>'
      );
    })
    .join('');
  return (
    '<figure class="samples"><figcaption>Provider router latency <small>Median</small></figcaption>' +
    tracks +
    '<p>One dot per successful call · common scale 0–' +
    max / 1000 +
    ' s</p></figure>'
  );
}
