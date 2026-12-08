import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useLanguage } from '../contexts/LanguageContext';

interface LoadingProps {
  isLoading: boolean;
  onLoadingComplete?: () => void;
}

const Loading: React.FC<LoadingProps> = ({ isLoading, onLoadingComplete }) => {
  const [progress, setProgress] = useState(0);
  const [textIndex, setTextIndex] = useState(1);
  const { t } = useLanguage();

  useEffect(() => {
    if (!isLoading) {
      onLoadingComplete?.();
    }
  }, [isLoading, onLoadingComplete]);

  useEffect(() => {
    if (isLoading) {
      const timer = setInterval(() => {
        setProgress(prev => (prev >= 100 ? 100 : prev + 1));
      }, 50);

      return () => clearInterval(timer);
    }
  }, [isLoading]);

  useEffect(() => {
    if (isLoading) {
      const textTimer = setInterval(() => {
        setTextIndex(prev => (prev % 4) + 1);
      }, 4000);

      return () => clearInterval(textTimer);
    }
  }, [isLoading]);

  return (
    <AnimatePresence>
      {isLoading && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-light-surface dark:bg-dark-surface"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.5 }}
        >
          <div className="relative flex flex-col items-center">
            {/* LT-759: the logo's pulse is CSS (index.css, lt-loading-*), on the compositor: an endless
                framer-motion fade left an endless copy running after this screen went, and the site's
                frame loop never stopped. The same moves. */}
            <div className="w-32 h-32 relative lt-loading-beat">
              <div className="absolute inset-0 lt-loading-fade">
                <img
                  src="/lightor-loading.webp"
                  alt=""
                  className="absolute inset-0 w-full h-full object-contain"
                />
              </div>
            </div>

            <motion.div 
              className="mt-12 w-48"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
            >
              <div className="h-1 bg-light-gray dark:bg-dark-gray rounded-full overflow-hidden">
                <motion.div
                  className="h-full bg-primary dark:bg-primary-dark"
                  initial={{ width: 0 }}
                  animate={{ width: `${progress}%` }}
                  transition={{ duration: 0.1 }}
                />
              </div>
              <div className="mt-2 flex flex-col items-center gap-2">
                <motion.div 
                  className="text-center text-sm font-medium text-light-text/60 dark:text-dark-text/60"
                  animate={{
                    scale: progress === 100 ? [1, 1.1, 1] : 1,
                  }}
                  transition={{ duration: 0.2 }}
                >
                  {progress}%
                </motion.div>

                <div className="h-6 relative w-72 flex justify-center">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={textIndex}
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -5 }}
                      transition={{ duration: 0.2 }}
                      className="absolute text-center text-sm font-medium text-light-text/80 dark:text-dark-text/80 whitespace-nowrap"
                    >
                      {t(`loading.step${textIndex}`)}
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>
            </motion.div>

            {/* Animated background effects */}
            <div className="absolute inset-0 -z-10" aria-hidden="true">
              <div className="absolute inset-0 bg-gradient-to-r from-primary/20 via-transparent to-primary-dark/20 dark:from-primary-dark/20 dark:to-primary/20 rounded-full blur-2xl lt-loading-halo" />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default Loading;