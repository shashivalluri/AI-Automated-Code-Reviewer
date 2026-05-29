import { createContext, useContext, useMemo, useState } from "react";

const ReviewContext = createContext(null);

export const ReviewProvider = ({ children }) => {
  const [currentReview, setCurrentReview] = useState(null);

  const value = useMemo(() => ({ currentReview, setCurrentReview }), [currentReview]);

  return <ReviewContext.Provider value={value}>{children}</ReviewContext.Provider>;
};

export const useReview = () => useContext(ReviewContext);
