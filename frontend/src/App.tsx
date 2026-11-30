import { Route, Routes } from 'react-router-dom';
import { MainLayout } from './layouts/MainLayout';
import { DashboardPage } from './pages/DashboardPage';
import { ImportQuestionsPage } from './pages/ImportQuestionsPage';
import { TopicsPage } from './pages/TopicsPage';
import { TopicQuestionsPage } from './pages/TopicQuestionsPage';
import { ExamSetupPage } from './pages/ExamSetupPage';
import { ExamPage } from './pages/ExamPage';
import { ExamResultsPage } from './pages/ExamResultsPage';
import { StatisticsPage } from './pages/StatisticsPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { MockSetupPage } from './pages/MockSetupPage';
import { MockExamPage } from './pages/MockExamPage';

export default function App() {
  return (
    <Routes>
      <Route element={<MainLayout />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/import" element={<ImportQuestionsPage />} />
        <Route path="/questions" element={<TopicsPage />} />
        <Route path="/questions/topic/:topicId" element={<TopicQuestionsPage />} />
        <Route path="/exam/setup" element={<ExamSetupPage />} />
        <Route path="/exam/:examId" element={<ExamPage />} />
        <Route path="/exam/:examId/results" element={<ExamResultsPage backTo="/" />} />
        <Route path="/history/:examId" element={<ExamResultsPage backTo="/" />} />
        <Route path="/mock" element={<MockSetupPage />} />
        <Route path="/mock/:examId" element={<MockExamPage />} />
        <Route path="/mock/:examId/results" element={<ExamResultsPage backTo="/mock" />} />
        <Route path="/statistics" element={<StatisticsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
