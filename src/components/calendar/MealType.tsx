import { Grid, Icon } from "@mui/material";
import "../../styles/containers.scss";
import { NonBorderedCell } from "./MealCalendar";
import EggIcon from "@mui/icons-material/Egg";
import LunchDiningIcon from "@mui/icons-material/LunchDining";
import SetMealIcon from "@mui/icons-material/SetMeal";

export default function MealType() {
  return (
    <Grid container>
      <Grid item xs={2} visibility="hidden">
        <NonBorderedCell></NonBorderedCell>
      </Grid>
      <Grid item xs={3}>
        <NonBorderedCell>
          <div className="flex_col_container">
            <Icon>
              <EggIcon></EggIcon>
            </Icon>
            <p>Breakfast</p>
          </div>
        </NonBorderedCell>
      </Grid>
      <Grid item xs={3}>
        <NonBorderedCell>
          <div className="flex_col_container">
            <Icon>
              <LunchDiningIcon></LunchDiningIcon>
            </Icon>
            <p>Lunch</p>
          </div>
        </NonBorderedCell>
      </Grid>
      <Grid item xs={3}>
        <NonBorderedCell>
          <div className="flex_col_container">
            <Icon>
              <SetMealIcon></SetMealIcon>
            </Icon>
            <p>Dinner</p>
          </div>
        </NonBorderedCell>
      </Grid>
    </Grid>
  );
}
