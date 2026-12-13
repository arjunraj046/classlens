import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { uploadForAssessment } from './api.js';
import { useApp } from './AppContext.jsx';
import { describeError } from './lib/errors.js';
import { ACCEPTED_EXTENSIONS, MAX_UPLOAD_MB } from './settings.js';

// Holds the current assessment above the pages, so it keeps running (and its
// result is kept) while the user moves between pages inside the app.

const JobContext = createContext(null);

const IDLE = {
  status: 'idle', // idle | working | done
  file: null,
  classTitle: '',
  classId: '',
  stage: 'uploading',
  stageDetail: null, // e.g. "Part 2 of 4"
  uploadProgress: 0,
  result: null,
  error: null,
};

export function AssessmentJobProvider({ children }) {
  const { password, handleUnauthorized } = useApp();
  const [job, setJob] = useState(IDLE);
  const abortRef = useRef(null);

  // Warn before closing or refreshing the tab mid-assessment.
  useEffect(() => {
    if (job.status !== 'working') return undefined;
    const warn = (e) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [job.status]);

  const selectFile = useCallback(
    (file) => {
      const ext = `.${file.name.split('.').pop()}`.toLowerCase();
      if (!ACCEPTED_EXTENSIONS.includes(ext)) {
        setJob({ ...IDLE, error: describeError({ status: 415 }) });
      } else if (file.size > MAX_UPLOAD_MB * 1024 * 1024) {
        setJob({ ...IDLE, error: describeError({ status: 413 }) });
      } else {
        // Keep any class details already typed in.
        setJob((j) => ({ ...IDLE, file, classTitle: j.classTitle, classId: j.classId }));
      }
    },
    [],
  );

  const start = useCallback(async () => {
    const controller = new AbortController();
    abortRef.current = controller;
    setJob((j) => ({ ...j, status: 'working', stage: 'uploading', stageDetail: null, uploadProgress: 0, error: null }));

    try {
      const result = await uploadForAssessment(job.file, password, {
        classTitle: job.classTitle.trim(),
        classId: job.classId.trim(),
        signal: controller.signal,
        onUploadProgress: (uploadProgress) => setJob((j) => ({ ...j, uploadProgress })),
        onStage: (stage, stageDetail = null) => setJob((j) => ({ ...j, stage, stageDetail })),
      });
      setJob((j) => ({ ...j, status: 'done', result }));
    } catch (err) {
      if (err.aborted) {
        setJob((j) => ({ ...j, status: 'idle' })); // cancelled: keep the file selected
      } else if (err.status === 401) {
        setJob((j) => ({ ...j, status: 'idle' }));
        handleUnauthorized();
      } else {
        setJob((j) => ({ ...j, status: 'idle', error: describeError(err) }));
      }
    } finally {
      abortRef.current = null;
    }
  }, [job.file, job.classTitle, job.classId, password, handleUnauthorized]);

  const value = {
    ...job,
    selectFile,
    setClassTitle: (classTitle) => setJob((j) => ({ ...j, classTitle })),
    setClassId: (classId) => setJob((j) => ({ ...j, classId })),
    start,
    cancel: () => abortRef.current?.abort(),
    removeFile: () => setJob(IDLE),
    reset: () => setJob(IDLE),
  };

  return <JobContext.Provider value={value}>{children}</JobContext.Provider>;
}

export function useAssessmentJob() {
  return useContext(JobContext);
}
