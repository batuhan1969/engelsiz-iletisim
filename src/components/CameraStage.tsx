import { useEffect, useRef } from 'react'
import { useAppState } from '../state/AppState'

export function CameraStage({ compact = false, showDetails = true }: { compact?: boolean; showDetails?: boolean }) {
  const { vision, recordOverlay, settings, updateSettings } = useAppState()
  const { videoRef, canvasRef, status, startCamera, startDemo } = vision
  const demo = status.mode === 'demo'
  const live = status.mode === 'camera'
  const stageRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!recordOverlay) return
    stageRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [recordOverlay])

  return (
    <section className={`camera-card ${compact ? 'compact' : ''}`} aria-labelledby="kamera-baslik">
      <div className="camera-toolbar">
        <div>
          <h2 id="kamera-baslik">{compact ? 'Kamera' : 'Canlı kamera ve iskelet'}</h2>
          <p className="muted small">{status.message}</p>
        </div>
        <div className="toolbar-actions">
          <button type="button" className="btn ghost" onClick={() => void startCamera()}>
            Kamerayı aç
          </button>
          {showDetails ? (
            <>
              <button type="button" className="btn ghost" onClick={startDemo}>
                Demo modu
              </button>
              <button
                type="button"
                className={`btn ghost ${settings.showSkeleton ? 'is-on' : ''}`}
                onClick={() => updateSettings({ showSkeleton: !settings.showSkeleton })}
                aria-pressed={settings.showSkeleton}
              >
                İskelet
              </button>
            </>
          ) : null}
        </div>
      </div>

      <div className="stage viewfinder" ref={stageRef}>
        <span className="corner tl" aria-hidden="true" />
        <span className="corner tr" aria-hidden="true" />
        <span className="corner bl" aria-hidden="true" />
        <span className="corner br" aria-hidden="true" />
        <video
          ref={videoRef}
          className={demo ? 'stage-video hidden-video' : 'stage-video'}
          playsInline
          muted
          autoPlay
        />
        <canvas ref={canvasRef} className="stage-canvas" aria-label="El ve vücut iskelet katmanı" />
        {recordOverlay ? (
          <div
            className={`record-overlay ${recordOverlay === 'KAYIT!' ? 'recording' : ''}`}
            aria-live="assertive"
          >
            <strong>{recordOverlay}</strong>
          </div>
        ) : null}
      </div>
      {showDetails ? (
      <div className="stage-badges">
          <span className={`badge ${demo ? 'warn' : live ? 'ok' : ''}`}>
            {demo ? 'Demo akış' : live ? 'Kamera' : 'Kapalı'}
          </span>
        <span className="badge">El: {status.hands}</span>
        <span className="badge">Nokta: {status.handLandmarks || 0}/21</span>
        {status.demoLabel ? <span className="badge accent">Demo işaret: {status.demoLabel}</span> : null}
      </div>
      ) : null}
    </section>
  )
}
