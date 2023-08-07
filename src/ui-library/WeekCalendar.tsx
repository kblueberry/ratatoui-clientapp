import { Grid } from "@mui/material";
import WeekDay, { WeekDayAddButton } from "./WeekDay";
import MealType from "./MealType";
import styled from "styled-components";
import WeekDayLabel from "./WeekDayLabel";

const WeekdayStyled = styled(WeekDay)`
  border: none;
  margin: 0.2em 0;
`;

const WeekDays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function WeekCalendar() {
  return (
    <div className="p-4 mx-auto d-flex justify-content-start align-items-end">
      <div>
        <Grid columns={3}>
          {WeekDays.map((day, index) => (
            <Grid item xs={2} key={index}>
              <WeekdayStyled>
                <WeekDayLabel name={day} />
              </WeekdayStyled>
            </Grid>
          ))}
        </Grid>
      </div>

      <div>
        <MealType></MealType>
        <Grid container>
          {Array.from(Array(21)).map((_, index) => (
            <Grid item xs={4} key={index}>
              <WeekDay>
                <WeekDayAddButton />
              </WeekDay>
            </Grid>
          ))}
        </Grid>
      </div>
    </div>
  );
}
