import { IconButton } from "@mui/material";
import AddIcon from '@mui/icons-material/Add';
import "../styles/containers.scss";
import "../styles/borders.scss";

export default function WeekDay() {
  return <div className="px-4 py-2 border_calendar_cell flex-container">
    <IconButton aria-label="delete" size="large" sx={{ width: "100%" }}>
      <AddIcon color="success" />
    </IconButton>
  </div>
}