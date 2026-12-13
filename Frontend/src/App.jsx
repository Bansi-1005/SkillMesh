// import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
// import ProtectedRoute from "./components/ProtectedRoute";
// import Login from "./pages/auth/Login";
// import Register from "./pages/auth/Register";

// import LearnerDashboard from "./pages/learner/LearnerDashboard";

// import AdminDashboard from "./pages/admin/AdminDashboard";

// import SuperAdminDashboard from "./pages/superadmin/SuperAdminDashboard";
// import SkillCategory from "./pages/superadmin/SkillCategory";
// import Skill from "./pages/superadmin/Skill";
// import SkillLevel from "./pages/superadmin/SkillLevel";
// import SkillRelationship from "./pages/superadmin/SkillRelationship";
// import UserManagement from "./pages/superadmin/UserManagement";
// import LearnerManagement from "./pages/admin/LearnerManagement";
// import JobRole from "./pages/superadmin/JobRole";
// import AssessmentManagement from "./pages/admin/AssessmentManagement";

// import RoleAccess from "./pages/superadmin/RoleAccess";

// export default function App() {
//   return (
//     <BrowserRouter>
//       <Routes>
//         <Route path="/" element={<Navigate to="/login" replace />} />
//         <Route path="/login" element={<Login />} />
//         <Route path="/register" element={<Register />} />

//         {/* Learner Routes */}

//         <Route path="/learner" element={<LearnerDashboard />} />

//         {/* Admin Routes */}
//         <Route path="/admin" element={<AdminDashboard />} />

//         <Route path="/admin/skills" element={<Skill role="Admin" />} />

//         <Route
//           path="/admin/skill-levels"
//           element={<SkillLevel role="Admin" />}
//         />

//         <Route
//           path="/admin/skill-relationships"
//           element={<SkillRelationship role="Admin" />}
//         />

//         <Route
//           path="/admin/users"
//           element={
//             <ProtectedRoute allowedRoles={["Admin"]}>
//               <LearnerManagement />
//             </ProtectedRoute>
//           }
//         />

//         <Route path="/admin/job-roles" element={<JobRole role="Admin" />} />

//         <Route
//               path="/admin/assessments"
//               element={
//                 <ProtectedRoute allowedRoles={["Admin"]}>
//                   <AssessmentManagement />
//                 </ProtectedRoute>
//               }
//               />

//         {/* Super Admin Routes */}
//         <Route path="/superadmin" element={<SuperAdminDashboard />} />

//         <Route path="/superadmin/users" element={<UserManagement />} />

//         <Route
//           path="/superadmin/skill-categories"
//           element={<SkillCategory />}
//         />

//         <Route path="/superadmin/skills" element={<Skill />} />

//         <Route
//           path="/superadmin/skill-levels"
//           element={<SkillLevel role="Super Admin" />}
//         />

//         <Route
//           path="/superadmin/skill-relationships"
//           element={<SkillRelationship role="Super Admin" />}
//         />
//         <Route
//           path="/superadmin/job-roles"
//           element={<JobRole role="Super Admin" />}
//         />

//         <Route
//           path="/superadmin/roles"
//           element={<RoleAccess />}
//         />
//         <Route path="*" element={<Navigate to="/login" replace />} />
//       </Routes>
//     </BrowserRouter>
//   );
// }



import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";

import ProtectedRoute from "./components/ProtectedRoute";

import Login from "./pages/auth/Login";
import Register from "./pages/auth/Register";

import LearnerDashboard from "./pages/learner/LearnerDashboard";
import AvailableAssessments from "./pages/learner/AvailableAssessments";
import TakeAssessment from "./pages/learner/TakeAssessment";
import AssessmentResult from "./pages/learner/AssessmentResult";
import CareerGoals from "./pages/learner/CareerGoals";
import MySkills from "./pages/learner/MySkills";
import SkillGapAnalysis from "./pages/learner/SkillGapAnalysis";
import LearningPath from "./pages/learner/LearningPath";

import AdminDashboard from "./pages/admin/AdminDashboard";
import AssessmentManagement from "./pages/admin/AssessmentManagement";
import AssessmentQuestions from "./pages/admin/AssessmentQuestions";
import LearnerManagement from "./pages/admin/LearnerManagement";
import QuestionBank from "./pages/admin/QuestionBank";
import CourseManagement from "./pages/admin/CourseManagement";

import SuperAdminDashboard from "./pages/superadmin/SuperAdminDashboard";
import SkillCategory from "./pages/superadmin/SkillCategory";
import Skill from "./pages/superadmin/Skill";
import SkillLevel from "./pages/superadmin/SkillLevel";
import SkillRelationship from "./pages/superadmin/SkillRelationship";
import UserManagement from "./pages/superadmin/UserManagement";
import JobRole from "./pages/superadmin/JobRole";
import RoleAccess from "./pages/superadmin/RoleAccess";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        {/* Learner Routes */}
        <Route
          path="/learner"
          element={
            <ProtectedRoute allowedRoles={["Learner"]}>
              <LearnerDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/learner/assessments"
          element={
            <ProtectedRoute allowedRoles={["Learner"]}>
              <AvailableAssessments />
            </ProtectedRoute>
          }
        />

        <Route
          path="/learner/assessments/:id"
          element={
            <ProtectedRoute allowedRoles={["Learner"]}>
              <TakeAssessment />
            </ProtectedRoute>
          }
        />

        <Route
          path="/learner/assessment-result"
          element={
            <ProtectedRoute allowedRoles={["Learner"]}>
              <AssessmentResult />
            </ProtectedRoute>
          }
        />


          <Route
  path="/learner/career-goals"
  element={
    <ProtectedRoute allowedRoles={["Learner"]}>
      <CareerGoals />
    </ProtectedRoute>
  }
/>

<Route
  path="/learner/skills"
  element={
    <ProtectedRoute allowedRoles={["Learner"]}>
      <MySkills />
    </ProtectedRoute>
  }
/>

<Route
  path="/learner/gaps"
  element={
    <ProtectedRoute allowedRoles={["Learner"]}>
      <SkillGapAnalysis />
    </ProtectedRoute>
  }
/>
<Route
  path="/learner/paths"
  element={
    <ProtectedRoute allowedRoles={["Learner"]}>
      <LearningPath />
    </ProtectedRoute>
  }
/>
        {/* Admin Routes */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={["Admin"]}>
              <AdminDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/skills"
          element={
            <ProtectedRoute allowedRoles={["Admin"]}>
              <Skill role="Admin" />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/skill-levels"
          element={
            <ProtectedRoute allowedRoles={["Admin"]}>
              <SkillLevel role="Admin" />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/skill-relationships"
          element={
            <ProtectedRoute allowedRoles={["Admin"]}>
              <SkillRelationship role="Admin" />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/users"
          element={
            <ProtectedRoute allowedRoles={["Admin"]}>
              <LearnerManagement />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/job-roles"
          element={
            <ProtectedRoute allowedRoles={["Admin"]}>
              <JobRole role="Admin" />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/assessments"
          element={
            <ProtectedRoute allowedRoles={["Admin"]}>
              <AssessmentManagement />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/assessments/:id/questions"
          element={
            <ProtectedRoute allowedRoles={["Admin"]}>
              <AssessmentQuestions />
            </ProtectedRoute>
          }
        />

<Route
  path="/admin/question-bank"
  element={
    <ProtectedRoute allowedRoles={["Admin"]}>
      <QuestionBank />
    </ProtectedRoute>
  }
/>


<Route
  path="/admin/courses"
  element={
    <ProtectedRoute allowedRoles={["Admin"]}>
      <CourseManagement />
    </ProtectedRoute>
  }
/>
        {/* Super Admin Routes */}
        <Route
          path="/superadmin"
          element={
            <ProtectedRoute allowedRoles={["Super Admin"]}>
              <SuperAdminDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/superadmin/users"
          element={
            <ProtectedRoute allowedRoles={["Super Admin"]}>
              <UserManagement />
            </ProtectedRoute>
          }
        />

        <Route
          path="/superadmin/skill-categories"
          element={
            <ProtectedRoute allowedRoles={["Super Admin"]}>
              <SkillCategory />
            </ProtectedRoute>
          }
        />

        <Route
          path="/superadmin/skills"
          element={
            <ProtectedRoute allowedRoles={["Super Admin"]}>
              <Skill />
            </ProtectedRoute>
          }
        />

        <Route
          path="/superadmin/skill-levels"
          element={
            <ProtectedRoute allowedRoles={["Super Admin"]}>
              <SkillLevel role="Super Admin" />
            </ProtectedRoute>
          }
        />

        <Route
          path="/superadmin/skill-relationships"
          element={
            <ProtectedRoute allowedRoles={["Super Admin"]}>
              <SkillRelationship role="Super Admin" />
            </ProtectedRoute>
          }
        />

        <Route
          path="/superadmin/job-roles"
          element={
            <ProtectedRoute allowedRoles={["Super Admin"]}>
              <JobRole role="Super Admin" />
            </ProtectedRoute>
          }
        />

        <Route
          path="/superadmin/roles"
          element={
            <ProtectedRoute allowedRoles={["Super Admin"]}>
              <RoleAccess />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}